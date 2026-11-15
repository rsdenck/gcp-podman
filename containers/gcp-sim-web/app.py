import json
import os
import uuid
from datetime import datetime, timezone
from flask import Flask, jsonify, send_from_directory, request, abort

app = Flask(__name__, static_folder="static", static_url_path="")

VERSION = os.environ.get("VERSION", "1.0.0")
PROJECT_ID = os.environ.get("GCP_PROJECT_ID", "prod-core-infra-4012")
PROJECT_NUMBER = os.environ.get("GCP_PROJECT_NUMBER", "849201948210")
PROJECT_NAME = os.environ.get("GCP_PROJECT_NAME", "prod-core-infrastructure")
REGION = os.environ.get("GCP_REGION", "us-central1")
NETWORK_CIDR = os.environ.get("GCP_NETWORK_CIDR", "10.124.20.0/24")

STATE_DIR = os.environ.get("GCP_STATE_DIR", "/var/lib/gcp-sim")


def _dir(name):
    path = os.path.join(STATE_DIR, name)
    os.makedirs(path, exist_ok=True)
    return path


INSTANCES_DIR = _dir("instances")
BUCKETS_DIR = _dir("buckets")
NETWORKS_DIR = _dir("networks")
PENDING_DIR = _dir("pending")
COMPLETED_DIR = _dir("completed")
DATASETS_DIR = _dir("datasets")
MODELS_DIR = _dir("models")
RUN_DIR = _dir("runservices")
BUDGETS_DIR = _dir("budgets")
SA_DIR = _dir("serviceaccounts")
OPERATIONS_DIR = _dir("operations")
CONTROL_DIR = _dir("control")
AGENT_HEARTBEAT = os.path.join(STATE_DIR, "agent.json")
AGENT_LOG = os.path.join(STATE_DIR, "agent.log")

ZONES = [
    "us-central1-a", "us-central1-b", "us-central1-c",
    "us-east1-b", "us-east1-c", "europe-west1-b", "southamerica-east1-a",
]
REGIONS = ["us-central1", "us-east1", "europe-west1", "southamerica-east1"]
MACHINE_TYPES = ["e2-micro", "e2-small", "e2-medium", "e2-standard-2", "e2-standard-4", "n2-standard-2"]
IMAGES = ["debian:12", "ubuntu:22.04", "rockylinux:9", "alpine:3.20"]


def _read_json(path, default=None):
    try:
        with open(path, "r") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return default


def _write_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        json.dump(data, f, indent=2, default=str)


def _now_iso():
    return datetime.now(timezone.utc).isoformat()


def _slug(value):
    return "".join(c if (c.isalnum() or c in "-_.") else "-" for c in str(value)).strip("-")


def _op_id():
    return uuid.uuid4().int >> 64


def _last_seg(value):
    if not value:
        return value
    return str(value).rstrip("/").split("/")[-1]


def _records(dirpath, suffix=".json"):
    out = []
    for entry in sorted(os.listdir(dirpath)):
        if entry.endswith(suffix):
            data = _read_json(os.path.join(dirpath, entry))
            if data:
                out.append(data)
    return out


def _container_image(body):
    source = ""
    for disk in body.get("disks", []) or []:
        params = (disk or {}).get("initializeParams", {}) or {}
        source = params.get("sourceImage") or params.get("sourceImageEncryptionKey", "")
        if source:
            break
    raw = (source or body.get("image") or "").lower()
    if "ubuntu" in raw:
        return "ubuntu:22.04"
    if "rocky" in raw or "centos" in raw:
        return "rockylinux:9"
    if "alpine" in raw:
        return "alpine:3.20"
    return "debian:12"


def _alloc_internal_ip():
    used = set()
    for inst in _records(INSTANCES_DIR):
        ip = inst.get("internalIp")
        if ip:
            used.add(ip)
    prefix = ".".join(NETWORK_CIDR.split("/")[0].split(".")[:3])
    for host in range(10, 250):
        candidate = f"{prefix}.{host}"
        if candidate not in used:
            return candidate
    return f"{prefix}.250"


def _alloc_external_ip():
    used = {i.get("externalIp") for i in _records(INSTANCES_DIR)}
    base = 34
    for a in range(64, 128):
        candidate = f"{base}.{a}.{(len(used) % 250) + 1}.{((len(used) * 7) % 250) + 1}"
        if candidate not in used:
            return candidate
    return None


@app.before_request
def _log_request():
    print(f"[REQ] {request.method} {request.path}", flush=True)


# ---------------------------------------------------------------------------
# Autenticacao / Projetos
# ---------------------------------------------------------------------------

@app.route("/auth/v1/oauth2/token", methods=["POST"])
def oauth_token():
    return jsonify({
        "access_token": "simulator-token-" + str(uuid.uuid4()),
        "expires_in": 3600,
        "token_type": "Bearer",
    })


def _project_obj(project):
    return {
        "name": f"projects/{project}",
        "projectId": project,
        "projectNumber": PROJECT_NUMBER,
        "displayName": PROJECT_NAME if project == PROJECT_ID else project,
        "state": "ACTIVE",
        "lifecycleState": "ACTIVE",
    }


@app.route("/cloudresourcemanager/v1/projects", methods=["GET"])
def crm_list_projects():
    return jsonify({"projects": [_project_obj(PROJECT_ID)]})


@app.route("/cloudresourcemanager/v1/projects/<project>", methods=["GET"])
def crm_get_project(project):
    return jsonify(_project_obj(project))


# ---------------------------------------------------------------------------
# Compute Engine - instancias reais
# ---------------------------------------------------------------------------

def _instance_obj(project, data):
    name = data.get("name")
    zone = data.get("zone", f"{REGION}-a")
    return {
        "kind": "compute#instance",
        "id": str(data.get("id", "")),
        "name": name,
        "zone": f"https://www.googleapis.com/compute/v1/projects/{project}/zones/{zone}",
        "machineType": f"https://www.googleapis.com/compute/v1/projects/{project}/zones/{zone}/machineTypes/{data.get('machine', 'e2-medium')}",
        "status": data.get("status", "PROVISIONING"),
        "creationTimestamp": data.get("created"),
        "networkInterfaces": [{
            "networkIP": data.get("internalIp"),
            "accessConfigs": [{"natIP": data.get("externalIp")}] if data.get("externalIp") else [],
        }],
        "selfLink": f"https://www.googleapis.com/compute/v1/projects/{project}/zones/{zone}/instances/{name}",
    }


def _compute_instances():
    return [d for d in _records(INSTANCES_DIR) if d.get("type") != "gke-cluster"]


@app.route("/compute/v1/projects/<project>/aggregated/instances", methods=["GET"])
def compute_instances_aggregated(project):
    by_zone = {}
    for data in _compute_instances():
        zone = data.get("zone", f"{REGION}-a")
        by_zone.setdefault(zone, {"instances": []})["instances"].append(_instance_obj(project, data))
    return jsonify({"kind": "compute#instanceAggregatedList", "items": by_zone})


@app.route("/compute/v1/projects/<project>/zones/<zone>/instances", methods=["GET"])
def compute_list_instances(project, zone):
    items = [_instance_obj(project, d) for d in _compute_instances() if d.get("zone") == zone]
    return jsonify({"kind": "compute#instanceList", "items": items})


@app.route("/compute/v1/projects/<project>/zones/<zone>/instances", methods=["POST"])
def compute_create_instance(project, zone):
    body = request.get_json(silent=True) or {}
    name = _slug(body.get("name") or f"vm-{uuid.uuid4().hex[:8]}")
    machine = _last_seg(body.get("machineType") or "e2-medium")
    image = _container_image(body)
    opid = _op_id()

    _write_json(os.path.join(PENDING_DIR, f"{opid}.json"), {
        "id": str(opid),
        "action": "create_instance",
        "name": name,
        "zone": zone,
        "machineType": machine,
        "image": image,
        "project": project,
        "created": _now_iso(),
        "status": "pending",
    })
    _write_json(os.path.join(INSTANCES_DIR, f"{name}.json"), {
        "id": str(opid),
        "name": name,
        "container": f"gcp-vm-{name}",
        "zone": zone,
        "machine": machine,
        "image": image,
        "internalIp": _alloc_internal_ip(),
        "externalIp": _alloc_external_ip(),
        "created": _now_iso(),
        "status": "PROVISIONING",
    })
    target_link = f"https://www.googleapis.com/compute/v1/projects/{project}/zones/{zone}/instances/{name}"
    _save_operation(f"operation-{opid}", project=project, target_link=target_link,
                    zone=zone, operation_type="insert", status="RUNNING")
    return jsonify({
        "kind": "compute#operation",
        "id": opid,
        "name": f"operation-{opid}",
        "operationType": "insert",
        "status": "RUNNING",
        "zone": zone,
        "targetLink": target_link,
        "selfLink": f"https://www.googleapis.com/compute/v1/projects/{project}/zones/{zone}/operations/operation-{opid}",
    }), 200


@app.route("/compute/v1/projects/<project>/zones/<zone>/instances/<name>", methods=["GET"])
def compute_get_instance(project, zone, name):
    data = _read_json(os.path.join(INSTANCES_DIR, f"{name}.json"))
    if not data or data.get("type") == "gke-cluster":
        abort(404)
    return jsonify(_instance_obj(project, data))


def _set_vm_status(name, status):
    path = os.path.join(INSTANCES_DIR, f"{name}.json")
    data = _read_json(path)
    if not data:
        return False
    data["status"] = status
    _write_json(path, data)
    return True


@app.route("/compute/v1/projects/<project>/zones/<zone>/instances/<name>/start", methods=["POST"])
def compute_start_instance(project, zone, name):
    ok = _set_vm_status(name, "RUNNING")
    if not ok:
        abort(404)
    opid = _op_id()
    _write_json(os.path.join(PENDING_DIR, f"{opid}.json"), {
        "id": str(opid), "action": "start_instance", "name": name,
        "zone": zone, "project": project, "created": _now_iso(), "status": "pending",
    })
    opname = f"operation-{opid}"
    target = f"https://www.googleapis.com/compute/v1/projects/{project}/zones/{zone}/instances/{name}"
    _save_operation(opname, project=project, target_link=target, zone=zone, operation_type="start", status="DONE")
    return jsonify({"kind": "compute#operation", "name": opname, "targetLink": target,
                    "status": "DONE", "operationType": "start"})


@app.route("/compute/v1/projects/<project>/zones/<zone>/instances/<name>/stop", methods=["POST"])
def compute_stop_instance(project, zone, name):
    ok = _set_vm_status(name, "STOPPED")
    if not ok:
        abort(404)
    opid = _op_id()
    _write_json(os.path.join(PENDING_DIR, f"{opid}.json"), {
        "id": str(opid), "action": "stop_instance", "name": name,
        "zone": zone, "project": project, "created": _now_iso(), "status": "pending",
    })
    opname = f"operation-{opid}"
    target = f"https://www.googleapis.com/compute/v1/projects/{project}/zones/{zone}/instances/{name}"
    _save_operation(opname, project=project, target_link=target, zone=zone, operation_type="stop", status="DONE")
    return jsonify({"kind": "compute#operation", "name": opname, "targetLink": target,
                    "status": "DONE", "operationType": "stop"})


@app.route("/compute/v1/projects/<project>/zones/<zone>/instances/<name>", methods=["DELETE"])
def compute_delete_instance(project, zone, name):
    opid = _op_id()
    _write_json(os.path.join(PENDING_DIR, f"{opid}.json"), {
        "id": str(opid), "action": "delete_instance", "name": name,
        "zone": zone, "project": project, "created": _now_iso(), "status": "pending",
    })
    state_path = os.path.join(INSTANCES_DIR, f"{name}.json")
    if os.path.exists(state_path):
        os.remove(state_path)
    target_link = f"https://www.googleapis.com/compute/v1/projects/{project}/zones/{zone}/instances/{name}"
    _save_operation(f"operation-{opid}", project=project, target_link=target_link,
                    zone=zone, operation_type="delete", status="DONE")
    return jsonify({
        "kind": "compute#operation", "id": opid, "name": f"operation-{opid}",
        "operationType": "delete", "status": "DONE", "targetLink": target_link,
    })


# ---------------------------------------------------------------------------
# Operacoes
# ---------------------------------------------------------------------------

def _operation(name, project, zone=None):
    if zone:
        selflink = f"https://www.googleapis.com/compute/v1/projects/{project}/zones/{zone}/operations/{name}"
    else:
        selflink = f"https://www.googleapis.com/compute/v1/projects/{project}/global/operations/{name}"
    stored = _read_json(os.path.join(OPERATIONS_DIR, f"{name}.json")) or {}
    op = {
        "kind": "compute#operation", "id": _stable_int(name), "name": name,
        "status": "DONE", "operationType": stored.get("operationType", "insert"),
        "progress": 100, "selfLink": selflink,
    }
    if stored.get("targetLink"):
        op["targetLink"] = stored["targetLink"]
    if stored.get("targetId"):
        op["targetId"] = stored["targetId"]
    if zone:
        op["zone"] = zone
    return jsonify(op)


def _save_operation(name, *, project, target_link=None, zone=None,
                    operation_type="insert", status="RUNNING"):
    _write_json(os.path.join(OPERATIONS_DIR, f"{name}.json"), {
        "name": name, "project": project, "targetLink": target_link,
        "zone": zone, "operationType": operation_type, "status": status,
    })


@app.route("/compute/v1/projects/<project>/zones/<zone>/operations/<operation>", methods=["GET", "POST"])
def compute_get_operation(project, zone, operation):
    return _operation(operation, project, zone)


@app.route("/compute/v1/projects/<project>/zones/<zone>/operations/<operation>/wait", methods=["GET", "POST"])
def compute_wait_operation(project, zone, operation):
    return _operation(operation, project, zone)


@app.route("/compute/v1/projects/<project>/global/operations/<operation>/wait", methods=["GET", "POST"])
def compute_wait_global_operation(project, operation):
    return _operation(operation, project)


@app.route("/compute/v1/projects/<project>", methods=["GET"])
def compute_get_project(project):
    return jsonify({
        "kind": "compute#project",
        "id": PROJECT_NUMBER,
        "name": project,
        "selfLink": f"https://www.googleapis.com/compute/v1/projects/{project}",
        "quotas": [],
    })


@app.route("/compute/v1/projects/<project>/zones", methods=["GET"])
def compute_list_zones(project):
    return jsonify({"kind": "compute#zoneList", "items": [_zone_obj(project, z) for z in ZONES]})


@app.route("/compute/v1/projects/<project>/zones/<zone>", methods=["GET"])
def compute_get_zone(project, zone):
    return jsonify(_zone_obj(project, zone))


def _stable_int(value):
    return int.from_bytes(str(value).encode()[:8], "big") % (10 ** 18)


def _zone_obj(project, zone):
    return {
        "kind": "compute#zone",
        "id": _stable_int(zone),
        "name": zone,
        "status": "UP",
        "region": f"https://www.googleapis.com/compute/v1/projects/{project}/regions/{zone.rsplit('-', 1)[0]}",
        "selfLink": f"https://www.googleapis.com/compute/v1/projects/{project}/zones/{zone}",
    }


@app.route("/compute/v1/projects/<project>/global/operations/<operation>", methods=["GET", "POST"])
def compute_get_global_operation(project, operation):
    return _operation(operation, project)


@app.route("/compute/v1/projects/<project>/zones/<zone>/operations", methods=["GET"])
def compute_list_operations(project, zone):
    return jsonify({"kind": "compute#operationList", "items": []})


@app.route("/api/v1/operations", methods=["GET"])
def api_operations():
    ops = []
    for entry in sorted(os.listdir(OPERATIONS_DIR), reverse=True)[:50]:
        if not entry.endswith(".json"):
            continue
        data = _read_json(os.path.join(OPERATIONS_DIR, entry))
        if data:
            ops.append(data)
    return jsonify({"operations": ops})


# ---------------------------------------------------------------------------
# Cloud Storage
# ---------------------------------------------------------------------------

@app.route("/storage/v1/b", methods=["GET"])
@app.route("/storage/v1/projects/<project>/buckets", methods=["GET"])
def storage_list_buckets(project=None):
    buckets = []
    for entry in sorted(os.listdir(BUCKETS_DIR)):
        p = os.path.join(BUCKETS_DIR, entry)
        if os.path.isdir(p):
            meta = _read_json(os.path.join(p, "meta.json"), {}) or {}
            buckets.append({
                "kind": "storage#bucket", "id": entry, "name": entry,
                "selfLink": f"https://www.googleapis.com/storage/v1/b/{entry}",
                "location": meta.get("location", "US"),
                "storageClass": meta.get("storageClass", "STANDARD"),
                "timeCreated": meta.get("created", _now_iso()),
            })
    return jsonify({"kind": "storage#buckets", "items": buckets})


@app.route("/storage/v1/b", methods=["POST"])
@app.route("/storage/v1/projects/<project>/buckets", methods=["POST"])
def storage_create_bucket(project=None):
    body = request.get_json(silent=True) or {}
    name = _slug(body.get("name"))
    if not name:
        return jsonify({"error": {"message": "nome do bucket e obrigatorio"}}), 400
    bucket_dir = os.path.join(BUCKETS_DIR, name)
    if os.path.exists(bucket_dir):
        return jsonify({"error": {"message": "bucket ja existe"}}), 409
    os.makedirs(bucket_dir, exist_ok=True)
    _write_json(os.path.join(bucket_dir, "meta.json"), {
        "name": name, "location": body.get("location", "US"),
        "storageClass": body.get("storageClass", "STANDARD"), "created": _now_iso(),
    })
    return jsonify({
        "kind": "storage#bucket", "id": name, "name": name,
        "selfLink": f"https://www.googleapis.com/storage/v1/b/{name}",
    }), 200


@app.route("/storage/v1/b/<bucket_name>", methods=["GET"])
def storage_get_bucket(bucket_name):
    meta = _read_json(os.path.join(BUCKETS_DIR, bucket_name, "meta.json"))
    if meta is None:
        abort(404)
    return jsonify({
        "kind": "storage#bucket", "id": bucket_name, "name": bucket_name,
        "location": meta.get("location", "US"),
        "storageClass": meta.get("storageClass", "STANDARD"),
        "timeCreated": meta.get("created"),
    })


@app.route("/storage/v1/b/<bucket_name>", methods=["DELETE"])
def storage_delete_bucket(bucket_name):
    import shutil
    bucket_dir = os.path.join(BUCKETS_DIR, bucket_name)
    if not os.path.isdir(bucket_dir):
        abort(404)
    shutil.rmtree(bucket_dir)
    return ("", 204)


@app.route("/storage/v1/b/<bucket_name>/o", methods=["GET"])
def storage_list_objects(bucket_name):
    bucket_dir = os.path.join(BUCKETS_DIR, bucket_name)
    if not os.path.isdir(bucket_dir):
        abort(404)
    objects = []
    for entry in sorted(os.listdir(bucket_dir)):
        if entry == "meta.json":
            continue
        p = os.path.join(bucket_dir, entry)
        if os.path.isfile(p):
            objects.append({
                "kind": "storage#object", "name": entry, "bucket": bucket_name,
                "size": str(os.path.getsize(p)), "updated": _now_iso(),
            })
    return jsonify({"kind": "storage#objects", "items": objects})


@app.route("/storage/v1/b/<bucket_name>/o/<path:object_name>", methods=["POST", "PUT"])
def storage_upload_object(bucket_name, object_name):
    bucket_dir = os.path.join(BUCKETS_DIR, bucket_name)
    if not os.path.isdir(bucket_dir):
        abort(404)
    data = request.get_data()
    dest = os.path.join(bucket_dir, _slug(object_name.replace("/", "_")))
    with open(dest, "wb") as f:
        f.write(data)
    return jsonify({"kind": "storage#object", "name": object_name, "bucket": bucket_name}), 200


# ---------------------------------------------------------------------------
# VPC / Redes
# ---------------------------------------------------------------------------

@app.route("/compute/v1/projects/<project>/global/networks", methods=["GET"])
def compute_networks(project):
    networks = []
    for entry in sorted(os.listdir(NETWORKS_DIR)):
        p = os.path.join(NETWORKS_DIR, entry)
        if os.path.isdir(p):
            meta = _read_json(os.path.join(p, "meta.json"), {}) or {}
            networks.append({
                "kind": "compute#network", "id": meta.get("id", entry), "name": entry,
                "selfLink": f"https://www.googleapis.com/compute/v1/projects/{project}/global/networks/{entry}",
                "autoCreateSubnetworks": meta.get("autoCreateSubnetworks", True),
                "subnet": meta.get("subnet"),
                "creationTimestamp": meta.get("created"),
            })
    return jsonify({"kind": "compute#networkList", "items": networks})


@app.route("/compute/v1/projects/<project>/global/networks", methods=["POST"])
def compute_create_network(project):
    body = request.get_json(silent=True) or {}
    name = _slug(body.get("name"))
    if not name:
        return jsonify({"error": {"message": "nome da rede e obrigatorio"}}), 400
    net_dir = os.path.join(NETWORKS_DIR, name)
    if os.path.exists(net_dir):
        return jsonify({"error": {"message": "rede ja existe"}}), 409
    os.makedirs(net_dir, exist_ok=True)
    _write_json(os.path.join(net_dir, "meta.json"), {
        "name": name, "id": name, "autoCreateSubnetworks": body.get("autoCreateSubnetworks", True),
        "subnet": body.get("subnet"), "created": _now_iso(),
    })
    opid = _op_id()
    _write_json(os.path.join(PENDING_DIR, f"{opid}.json"), {
        "id": str(opid), "action": "create_network", "name": name,
        "project": project, "created": _now_iso(), "status": "pending",
    })
    return jsonify({
        "kind": "compute#operation", "status": "DONE", "operationType": "insert",
        "targetLink": f"https://www.googleapis.com/compute/v1/projects/{project}/global/networks/{name}",
    })


@app.route("/compute/v1/projects/<project>/global/networks/<name>", methods=["GET"])
def compute_get_network(project, name):
    meta = _read_json(os.path.join(NETWORKS_DIR, name, "meta.json"))
    if meta is None:
        abort(404)
    return jsonify({
        "kind": "compute#network", "id": meta.get("id", name), "name": name,
        "selfLink": f"https://www.googleapis.com/compute/v1/projects/{project}/global/networks/{name}",
        "autoCreateSubnetworks": meta.get("autoCreateSubnetworks", True),
    })


@app.route("/compute/v1/projects/<project>/global/networks/<name>", methods=["DELETE"])
def compute_delete_network(project, name):
    import shutil
    net_dir = os.path.join(NETWORKS_DIR, name)
    if not os.path.isdir(net_dir):
        abort(404)
    shutil.rmtree(net_dir)
    opid = _op_id()
    _write_json(os.path.join(PENDING_DIR, f"{opid}.json"), {
        "id": str(opid), "action": "delete_network", "name": name,
        "project": project, "created": _now_iso(), "status": "pending",
    })
    return jsonify({"kind": "compute#operation", "status": "DONE", "operationType": "delete"})


# ---------------------------------------------------------------------------
# GKE
# ---------------------------------------------------------------------------

def _clusters(project, location):
    out = []
    for data in _records(INSTANCES_DIR):
        if data.get("type") != "gke-cluster":
            continue
        if location not in ("-", "global", data.get("location")):
            continue
        out.append({
            "name": data.get("name"),
            "status": data.get("status", "RUNNING"),
            "location": data.get("location", location),
            "endpoint": data.get("endpoint", ""),
            "currentMasterVersion": data.get("version", "1.31.1-gke.1846000"),
            "currentNodeCount": data.get("nodeCount", 0),
            "selfLink": f"https://container.googleapis.com/v1/projects/{project}/locations/{data.get('location', location)}/clusters/{data.get('name')}",
        })
    return out


@app.route("/container/v1/projects/<project>/locations/<location>/clusters", methods=["GET"])
def container_list_clusters(project, location):
    return jsonify({"clusters": _clusters(project, location)})


@app.route("/container/v1/projects/<project>/locations/<location>/clusters", methods=["POST"])
def container_create_cluster(project, location):
    body = request.get_json(silent=True) or {}
    name = _slug(body.get("name") or (body.get("cluster") or {}).get("name") or f"gke-{uuid.uuid4().hex[:8]}")
    opid = _op_id()
    _write_json(os.path.join(PENDING_DIR, f"{opid}.json"), {
        "id": str(opid), "action": "create_gke_cluster", "name": name,
        "location": location, "project": project, "created": _now_iso(), "status": "pending",
    })
    _write_json(os.path.join(INSTANCES_DIR, f"{name}.json"), {
        "id": str(opid), "name": name, "type": "gke-cluster", "location": location,
        "nodeCount": body.get("initialNodeCount", 3), "created": _now_iso(), "status": "PROVISIONING",
    })
    return jsonify({"name": name, "status": "PROVISIONING", "location": location}), 200


@app.route("/container/v1/projects/<project>/locations/<location>/clusters/<name>", methods=["GET"])
def container_get_cluster(project, location, name):
    for c in _clusters(project, location):
        if c["name"] == name:
            return jsonify(c)
    abort(404)


@app.route("/container/v1/projects/<project>/locations/<location>/clusters/<name>", methods=["DELETE"])
def container_delete_cluster(project, location, name):
    path = os.path.join(INSTANCES_DIR, f"{name}.json")
    data = _read_json(path)
    if not data or data.get("type") != "gke-cluster":
        abort(404)
    os.remove(path)
    opid = _op_id()
    _write_json(os.path.join(PENDING_DIR, f"{opid}.json"), {
        "id": str(opid), "action": "delete_gke_cluster", "name": name,
        "location": location, "project": project, "created": _now_iso(), "status": "pending",
    })
    return jsonify({"name": name, "status": "DELETING"})


# ---------------------------------------------------------------------------
# BigQuery
# ---------------------------------------------------------------------------

def _dataset_dir(dataset):
    return os.path.join(DATASETS_DIR, dataset)


@app.route("/bigquery/v2/projects/<project>/datasets", methods=["GET"])
def bq_list_datasets(project):
    datasets = []
    for entry in sorted(os.listdir(DATASETS_DIR)):
        meta = _read_json(os.path.join(DATASETS_DIR, entry, "meta.json"))
        if not meta:
            continue
        datasets.append({
            "kind": "bigquery#dataset",
            "id": f"{project}:{entry}",
            "datasetReference": {"datasetId": entry, "projectId": project},
            "location": meta.get("location", "US"),
            "creationTime": meta.get("creationTime"),
        })
    return jsonify({"kind": "bigquery#datasetList", "datasets": datasets})


@app.route("/bigquery/v2/projects/<project>/datasets", methods=["POST"])
def bq_create_dataset(project):
    body = request.get_json(silent=True) or {}
    ref = body.get("datasetReference") or {}
    dsid = _slug(ref.get("datasetId") or body.get("datasetId") or body.get("id"))
    if not dsid:
        return jsonify({"error": {"message": "datasetId obrigatorio"}}), 400
    if os.path.exists(_dataset_dir(dsid)):
        return jsonify({"error": {"message": "dataset ja existe"}}), 409
    _write_json(os.path.join(_dataset_dir(dsid), "meta.json"), {
        "id": dsid, "location": body.get("location", "US"), "creationTime": _now_iso(),
    })
    return jsonify({
        "kind": "bigquery#dataset", "id": f"{project}:{dsid}",
        "datasetReference": {"datasetId": dsid, "projectId": project},
        "location": body.get("location", "US"),
    })


@app.route("/bigquery/v2/projects/<project>/datasets/<dataset>", methods=["GET"])
def bq_get_dataset(project, dataset):
    meta = _read_json(os.path.join(_dataset_dir(dataset), "meta.json"))
    if not meta:
        abort(404)
    return jsonify({
        "kind": "bigquery#dataset", "id": f"{project}:{dataset}",
        "datasetReference": {"datasetId": dataset, "projectId": project},
        "location": meta.get("location", "US"),
    })


@app.route("/bigquery/v2/projects/<project>/datasets/<dataset>", methods=["DELETE"])
def bq_delete_dataset(project, dataset):
    import shutil
    d = _dataset_dir(dataset)
    if not os.path.isdir(d):
        abort(404)
    shutil.rmtree(d)
    return ("", 204)


@app.route("/bigquery/v2/projects/<project>/datasets/<dataset>/tables", methods=["GET"])
def bq_list_tables(project, dataset):
    tables_dir = os.path.join(_dataset_dir(dataset), "tables")
    tables = []
    if os.path.isdir(tables_dir):
        for entry in sorted(os.listdir(tables_dir)):
            meta = _read_json(os.path.join(tables_dir, entry))
            if meta:
                tables.append({
                    "kind": "bigquery#table",
                    "id": f"{project}:{dataset}.{meta['tableId']}",
                    "tableReference": {"projectId": project, "datasetId": dataset, "tableId": meta["tableId"]},
                    "numRows": str(meta.get("numRows", 0)),
                    "type": "TABLE",
                })
    return jsonify({"kind": "bigquery#tableList", "tables": tables})


@app.route("/bigquery/v2/projects/<project>/datasets/<dataset>/tables", methods=["POST"])
def bq_create_table(project, dataset):
    if not os.path.isdir(_dataset_dir(dataset)):
        abort(404)
    body = request.get_json(silent=True) or {}
    ref = body.get("tableReference") or {}
    table = _slug(ref.get("tableId") or body.get("tableId"))
    if not table:
        return jsonify({"error": {"message": "tableId obrigatorio"}}), 400
    tables_dir = os.path.join(_dataset_dir(dataset), "tables")
    os.makedirs(tables_dir, exist_ok=True)
    if os.path.exists(os.path.join(tables_dir, f"{table}.json")):
        return jsonify({"error": {"message": "tabela ja existe"}}), 409
    _write_json(os.path.join(tables_dir, f"{table}.json"), {
        "tableId": table, "numRows": 0, "created": _now_iso(),
        "schema": body.get("schema", {}),
    })
    return jsonify({
        "kind": "bigquery#table",
        "tableReference": {"projectId": project, "datasetId": dataset, "tableId": table},
    })


@app.route("/bigquery/v2/projects/<project>/datasets/<dataset>/tables/<table>", methods=["DELETE"])
def bq_delete_table(project, dataset, table):
    path = os.path.join(_dataset_dir(dataset), "tables", f"{table}.json")
    if not os.path.isfile(path):
        abort(404)
    os.remove(path)
    return ("", 204)


# ---------------------------------------------------------------------------
# Vertex AI
# ---------------------------------------------------------------------------

@app.route("/aiplatform/v1/projects/<project>/locations/<location>/models", methods=["GET"])
def vertex_list_models(project, location):
    models = []
    for m in _records(MODELS_DIR):
        if m.get("location") not in (None, location):
            continue
        name = m.get("name")
        models.append({
            "name": f"projects/{project}/locations/{m.get('location', location)}/models/{name}",
            "displayName": m.get("displayName", name),
            "state": m.get("state", "ACTIVE"),
            "createTime": m.get("created"),
            "versionId": "1",
        })
    return jsonify({"models": models})


@app.route("/aiplatform/v1/projects/<project>/locations/<location>/models", methods=["POST"])
def vertex_create_model(project, location):
    body = request.get_json(silent=True) or {}
    name = _slug(body.get("displayName") or body.get("name") or f"model-{uuid.uuid4().hex[:8]}")
    if os.path.exists(os.path.join(MODELS_DIR, f"{name}.json")):
        return jsonify({"error": {"message": "modelo ja existe"}}), 409
    _write_json(os.path.join(MODELS_DIR, f"{name}.json"), {
        "name": name, "displayName": body.get("displayName", name),
        "location": location, "state": "ACTIVE", "created": _now_iso(),
    })
    return jsonify({
        "name": f"projects/{project}/locations/{location}/models/{name}",
        "displayName": body.get("displayName", name), "state": "ACTIVE",
    })


@app.route("/aiplatform/v1/projects/<project>/locations/<location>/models/<name>", methods=["DELETE"])
def vertex_delete_model(project, location, name):
    path = os.path.join(MODELS_DIR, f"{name}.json")
    if not os.path.isfile(path):
        abort(404)
    os.remove(path)
    return jsonify({"done": True})


# ---------------------------------------------------------------------------
# Cloud Run (v2)
# ---------------------------------------------------------------------------

@app.route("/v2/projects/<project>/locations/<location>/services", methods=["GET"])
def run_list_services(project, location):
    services = []
    for s in _records(RUN_DIR):
        if s.get("location") not in (None, location):
            continue
        nm = s.get("name")
        services.append({
            "name": f"projects/{project}/locations/{s.get('location', location)}/services/{nm}",
            "uid": s.get("id"),
            "uri": f"https://{nm}-{s.get('id')}.run.app",
            "state": s.get("state", "ACTIVE"),
            "createTime": s.get("created"),
            "image": s.get("image"),
        })
    return jsonify({"services": services})


@app.route("/v2/projects/<project>/locations/<location>/services", methods=["POST"])
def run_create_service(project, location):
    body = request.get_json(silent=True) or {}
    svc = body.get("service") or body
    name = _slug(svc.get("name") or svc.get("serviceId") or f"svc-{uuid.uuid4().hex[:8]}")
    if os.path.exists(os.path.join(RUN_DIR, f"{name}.json")):
        return jsonify({"error": {"message": "servico ja existe"}}), 409
    sid = uuid.uuid4().hex[:8]
    image = svc.get("image", "gcr.io/cloudrun/hello")
    _write_json(os.path.join(RUN_DIR, f"{name}.json"), {
        "id": sid, "name": name, "location": location, "state": "ACTIVE",
        "image": image, "created": _now_iso(),
    })
    return jsonify({
        "name": f"projects/{project}/locations/{location}/services/{name}",
        "uid": sid, "uri": f"https://{name}-{sid}.run.app", "state": "ACTIVE",
    })


@app.route("/v2/projects/<project>/locations/<location>/services/<name>", methods=["GET"])
def run_get_service(project, location, name):
    s = _read_json(os.path.join(RUN_DIR, f"{name}.json"))
    if not s:
        abort(404)
    return jsonify({
        "name": f"projects/{project}/locations/{s.get('location', location)}/services/{name}",
        "uid": s.get("id"), "uri": f"https://{name}-{s.get('id')}.run.app",
        "state": s.get("state", "ACTIVE"), "image": s.get("image"),
    })


@app.route("/v2/projects/<project>/locations/<location>/services/<name>", methods=["DELETE"])
def run_delete_service(project, location, name):
    path = os.path.join(RUN_DIR, f"{name}.json")
    if not os.path.isfile(path):
        abort(404)
    os.remove(path)
    return jsonify({"done": True})


# ---------------------------------------------------------------------------
# IAM
# ---------------------------------------------------------------------------

def _sa_obj(project, sa):
    email = sa.get("email")
    return {
        "name": f"projects/{project}/serviceAccounts/{email}",
        "email": email,
        "uniqueId": str(sa.get("uniqueId", "")),
        "displayName": sa.get("displayName", email.split("@")[0]),
        "oauth2ClientId": str(sa.get("uniqueId", "")),
        "disabled": sa.get("disabled", False),
    }


@app.route("/iam/v1/projects/<project>/serviceAccounts", methods=["GET"])
def iam_list_service_accounts(project):
    return jsonify({"accounts": [_sa_obj(project, sa) for sa in _records(SA_DIR)]})


@app.route("/iam/v1/projects/<project>/serviceAccounts", methods=["POST"])
def iam_create_service_account(project):
    body = request.get_json(silent=True) or {}
    account_id = _slug(body.get("accountId") or f"sa-{uuid.uuid4().hex[:8]}")
    email = f"{account_id}@{project}.iam.gserviceaccount.com"
    sa_body = body.get("serviceAccount") or {}
    if os.path.exists(os.path.join(SA_DIR, f"{account_id}.json")):
        return jsonify({"error": {"message": "service account ja existe"}}), 409
    _write_json(os.path.join(SA_DIR, f"{account_id}.json"), {
        "email": email, "accountId": account_id,
        "displayName": sa_body.get("displayName", account_id),
        "uniqueId": _op_id(), "created": _now_iso(), "disabled": False,
    })
    return jsonify(_sa_obj(project, _read_json(os.path.join(SA_DIR, f"{account_id}.json"))))


@app.route("/iam/v1/projects/<project>/serviceAccounts/<path:email>", methods=["DELETE"])
def iam_delete_service_account(project, email):
    account_id = email.split("@")[0]
    path = os.path.join(SA_DIR, f"{account_id}.json")
    if not os.path.isfile(path):
        abort(404)
    os.remove(path)
    return ("", 204)


# ---------------------------------------------------------------------------
# Billing (info real + budgets persistidos)
# ---------------------------------------------------------------------------

@app.route("/billing/v1/projects/<project>/billingInfo", methods=["GET"])
def billing_info(project):
    return jsonify({
        "name": f"projects/{project}/billingInfo",
        "projectId": project,
        "billingAccountName": "billingAccounts/00A1B2-C3D4E5-F6G7H8",
        "billingEnabled": True,
    })


@app.route("/billing/v1/projects/<project>/budgets", methods=["GET"])
def billing_list_budgets(project):
    return jsonify({"budgets": _records(BUDGETS_DIR)})


@app.route("/billing/v1/projects/<project>/budgets", methods=["POST"])
def billing_create_budget(project):
    body = request.get_json(silent=True) or {}
    name = _slug(body.get("name") or f"budget-{uuid.uuid4().hex[:8]}")
    if os.path.exists(os.path.join(BUDGETS_DIR, f"{name}.json")):
        return jsonify({"error": {"message": "budget ja existe"}}), 409
    _write_json(os.path.join(BUDGETS_DIR, f"{name}.json"), {
        "name": name, "amount": body.get("amount", 1000.0),
        "currency": body.get("currency", "USD"),
        "threshold": body.get("threshold", 0.8), "created": _now_iso(),
    })
    return jsonify({"name": f"projects/{project}/budgets/{name}",
                    "amount": body.get("amount", 1000.0)})


@app.route("/billing/v1/projects/<project>/budgets/<name>", methods=["DELETE"])
def billing_delete_budget(project, name):
    path = os.path.join(BUDGETS_DIR, f"{name}.json")
    if not os.path.isfile(path):
        abort(404)
    os.remove(path)
    return ("", 204)


# ---------------------------------------------------------------------------
# Registro generico de recursos (persistencia real em disco)
# Sustenta as abas secundarias da GUI: templates, firewalls, rotas, NAT,
# enderecos IP, transferencias, jobs, notebooks, politicas, auditoria, etc.
# ---------------------------------------------------------------------------

RESOURCES_DIR = _dir("resources")


def _kind_dir(kind):
    path = os.path.join(RESOURCES_DIR, _slug(kind))
    os.makedirs(path, exist_ok=True)
    return path


def _list_resources(kind):
    return _records(_kind_dir(kind))


@app.route("/api/v1/resources/<kind>", methods=["GET"])
def resources_list(kind):
    return jsonify({"kind": kind, "items": _list_resources(kind), "mock": False})


@app.route("/api/v1/resources/<kind>", methods=["POST"])
def resources_create(kind):
    body = request.get_json(silent=True) or {}
    name = _slug(body.get("name") or body.get("id") or f"{kind}-{uuid.uuid4().hex[:8]}")
    path = os.path.join(_kind_dir(kind), f"{name}.json")
    if os.path.exists(path):
        return jsonify({"error": {"message": f"{kind} '{name}' ja existe"}}), 409
    record = {**body, "name": name, "id": name,
              "status": body.get("status", "ACTIVE"), "created": _now_iso()}
    _write_json(path, record)
    return jsonify(record), 200


@app.route("/api/v1/resources/<kind>/<name>", methods=["GET"])
def resources_get(kind, name):
    data = _read_json(os.path.join(_kind_dir(kind), f"{_slug(name)}.json"))
    if not data:
        abort(404)
    return jsonify(data)


@app.route("/api/v1/resources/<kind>/<name>", methods=["DELETE"])
def resources_delete(kind, name):
    path = os.path.join(_kind_dir(kind), f"{_slug(name)}.json")
    if not os.path.isfile(path):
        abort(404)
    os.remove(path)
    return ("", 204)


# ---------------------------------------------------------------------------
# Inventario / health / versao / servicos
# ---------------------------------------------------------------------------

@app.route("/api/v1/inventory")
def inventory():
    vms = _compute_instances()
    clusters = [d for d in _records(INSTANCES_DIR) if d.get("type") == "gke-cluster"]
    buckets = [e for e in os.listdir(BUCKETS_DIR) if os.path.isdir(os.path.join(BUCKETS_DIR, e))]
    datasets = [e for e in os.listdir(DATASETS_DIR) if os.path.isdir(os.path.join(DATASETS_DIR, e))]
    networks = [e for e in os.listdir(NETWORKS_DIR) if os.path.isdir(os.path.join(NETWORKS_DIR, e))]
    return jsonify({
        "project": _project_obj(PROJECT_ID),
        "region": REGION,
        "counts": {
            "instances": len(vms),
            "instancesRunning": sum(1 for v in vms if v.get("status") == "RUNNING"),
            "gkeClusters": len(clusters),
            "buckets": len(buckets),
            "networks": len(networks),
            "bigqueryDatasets": len(datasets),
            "vertexModels": len(_records(MODELS_DIR)),
            "cloudRunServices": len(_records(RUN_DIR)),
            "serviceAccounts": len(_records(SA_DIR)),
            "budgets": len(_records(BUDGETS_DIR)),
        },
        "mock": False,
    })


@app.route("/health")
def health():
    return jsonify({"status": "healthy", "version": VERSION, "service": "gcp-sim-web", "mock": False})


@app.route("/api/v1/version")
def version():
    return jsonify({
        "version": VERSION, "project": PROJECT_NAME, "projectId": PROJECT_ID,
        "projectNumber": PROJECT_NUMBER, "region": REGION, "networkCidr": NETWORK_CIDR,
        "zones": ZONES, "regions": REGIONS, "machineTypes": MACHINE_TYPES,
        "images": IMAGES, "mock": False,
    })


@app.route("/api/v1/simulator")
def simulator_status():
    hb = _read_json(AGENT_HEARTBEAT) or {}
    paused = os.path.exists(os.path.join(CONTROL_DIR, "paused"))
    last_seen = hb.get("lastSeen")
    online = False
    if last_seen:
        try:
            seen = datetime.fromisoformat(last_seen)
            online = (datetime.now(timezone.utc) - seen).total_seconds() < 30
        except ValueError:
            online = False
    counts = {
        "pending": _count_json(PENDING_DIR),
        "completed": _count_json(COMPLETED_DIR),
        "instances": _count_json(INSTANCES_DIR),
        "operations": _count_json(OPERATIONS_DIR),
        "resources": _count_json(RESOURCES_DIR),
    }
    return jsonify({
        "agent": {
            "online": online, "paused": paused, "pid": hb.get("pid"),
            "started": hb.get("started"), "lastSeen": last_seen,
        },
        "counts": counts,
        "stateDir": STATE_DIR,
        "version": VERSION,
        "projectId": PROJECT_ID,
        "mock": False,
    })


@app.route("/api/v1/simulator/pause", methods=["POST"])
def simulator_pause():
    _write_json(os.path.join(CONTROL_DIR, "paused"), {"pausedAt": _now_iso()})
    return jsonify({"paused": True})


@app.route("/api/v1/simulator/resume", methods=["POST"])
def simulator_resume():
    path = os.path.join(CONTROL_DIR, "paused")
    if os.path.isfile(path):
        os.remove(path)
    return jsonify({"paused": False})


@app.route("/api/v1/simulator/logs")
def simulator_logs():
    try:
        lines = int(request.args.get("lines", 200))
    except ValueError:
        lines = 200
    lines = max(1, min(lines, 2000))
    content = ""
    if os.path.isfile(AGENT_LOG):
        try:
            with open(AGENT_LOG, "r", errors="replace") as fh:
                content = "".join(fh.readlines()[-lines:])
        except OSError:
            content = ""
    return jsonify({"lines": content.splitlines(), "mock": False})


def _count_json(path):
    try:
        if os.path.abspath(path) == os.path.abspath(RESOURCES_DIR):
            total = 0
            for entry in os.listdir(path):
                sub = os.path.join(path, entry)
                if os.path.isdir(sub):
                    total += _count_json(sub)
            return total
        return sum(1 for e in os.listdir(path) if e.endswith(".json"))
    except OSError:
        return 0


GCP_SERVICES = [
    {"id": "dashboard", "name": "Cloud Overview", "category": "Management", "icon": "dashboard",
     "color": "#1a73e8", "tagline": "Unified project health, resource inventory, billing summary, and active APIs.",
     "subLinks": ["Dashboard", "Activity", "Operations"]},
    {"id": "compute", "name": "Compute Engine", "category": "Compute", "icon": "dns",
     "color": "#1a73e8", "tagline": "High-performance, scalable virtual machines running in Google's global data centers.",
     "subLinks": ["VM Instances", "Instance Templates", "Machine Images", "Disks & Snapshots"]},
    {"id": "gke", "name": "Kubernetes Engine (GKE)", "category": "Compute", "icon": "hub",
     "color": "#1a73e8", "tagline": "Enterprise-grade managed Kubernetes with Autopilot and Standard modes.",
     "subLinks": ["Clusters", "Workloads", "Services & Ingress", "Config", "Storage", "Network", "Security", "Node pools", "Backup for GKE", "Fleet Management", "Config Sync", "Release channels", "Observability", "Autopilot", "Marketplace", "Helm releases", "Upgrades", "Nodes", "Logs"]},
    {"id": "cloudrun", "name": "Cloud Run", "category": "Compute", "icon": "rocket_launch",
     "color": "#1a73e8", "tagline": "Fully managed serverless platform for containerized apps and jobs that scale to zero.",
     "subLinks": ["Services", "Jobs", "Worker Pools", "Integrations"]},
    {"id": "functions", "name": "Cloud Run functions", "category": "Compute", "icon": "functions",
     "color": "#1a73e8", "tagline": "Event-driven serverless functions that scale automatically from zero.",
     "subLinks": ["Functions", "Triggers", "Runtimes"]},
    {"id": "appengine", "name": "App Engine", "category": "Compute", "icon": "web",
     "color": "#1a73e8", "tagline": "Fully managed serverless application platform for web and mobile backends.",
     "subLinks": ["Applications", "Services", "Versions"]},
    {"id": "batch", "name": "Batch", "category": "Compute", "icon": "view_list",
     "color": "#1a73e8", "tagline": "Fully managed batch processing for scheduled workloads at any scale.",
     "subLinks": ["Jobs", "Job Templates"]},
    {"id": "storage", "name": "Cloud Storage", "category": "Storage", "icon": "folder_special",
     "color": "#1a73e8", "tagline": "Unified, durable, globally accessible object storage for exabytes of unstructured data.",
     "subLinks": ["Buckets", "Transfer Service", "Storage Insights", "HMAC Keys"]},
    {"id": "filestore", "name": "Filestore", "category": "Storage", "icon": "folder_shared",
     "color": "#1a73e8", "tagline": "Fully managed NFS file servers for low-latency shared file storage.",
     "subLinks": ["Instances", "Backups", "Snapshots"]},
    {"id": "backup", "name": "Backup and DR Service", "category": "Storage", "icon": "backup",
     "color": "#1a73e8", "tagline": "Centralized backup and disaster recovery for cloud and on-prem workloads.",
     "subLinks": ["Backup Vaults", "Backup Plans", "Restores"]},
    {"id": "bigquery", "name": "BigQuery", "category": "Data & Analytics", "icon": "analytics",
     "color": "#1a73e8", "tagline": "Serverless, AI-ready enterprise data warehouse with built-in BigQuery ML and BI Engine.",
     "subLinks": ["BigQuery Studio", "Data Transfers", "Scheduled Queries", "Capacity Management"]},
    {"id": "pubsub", "name": "Pub/Sub", "category": "Data & Analytics", "icon": "rss_feed",
     "color": "#1a73e8", "tagline": "Asynchronous, scalable messaging for event-driven systems and streaming analytics.",
     "subLinks": ["Topics", "Subscriptions", "Snapshots"]},
    {"id": "dataflow", "name": "Dataflow", "category": "Data & Analytics", "icon": "waves",
     "color": "#1a73e8", "tagline": "Serverless stream and batch data processing for unified pipelines.",
     "subLinks": ["Jobs", "Pipelines"]},
    {"id": "dataproc", "name": "Dataproc", "category": "Data & Analytics", "icon": "account_tree",
     "color": "#1a73e8", "tagline": "Managed Spark and Hadoop for fast, cost-effective data processing.",
     "subLinks": ["Clusters", "Jobs", "Batches"]},
    {"id": "composer", "name": "Cloud Composer", "category": "Data & Analytics", "icon": "orchestration",
     "color": "#1a73e8", "tagline": "Fully managed Apache Airflow for authoring and orchestrating workflows.",
     "subLinks": ["Environments", "DAGs", "Runs"]},
    {"id": "datastream", "name": "Datastream", "category": "Data & Analytics", "icon": "sync_alt",
     "color": "#1a73e8", "tagline": "Serverless change data capture and replication for databases.",
     "subLinks": ["Streams", "Connection Profiles", "Private Connectivity"]},
    {"id": "dataplex", "name": "Dataplex", "category": "Data & Analytics", "icon": "layers",
     "color": "#1a73e8", "tagline": "Intelligent data fabric for unified governance and analytics across data lakes.",
     "subLinks": ["Lakes", "Zones", "Data Assets", "Catalog"]},
    {"id": "looker", "name": "Looker", "category": "Data & Analytics", "icon": "insights",
     "color": "#1a73e8", "tagline": "Enterprise BI and embedded analytics with governed, real-time data.",
     "subLinks": ["Instances", "Projects", "Looks"]},
    {"id": "cloudsql", "name": "Cloud SQL", "category": "Databases", "icon": "storage",
     "color": "#1a73e8", "tagline": "Fully managed relational databases for MySQL, PostgreSQL, and SQL Server.",
     "subLinks": ["Instances", "Backups", "Connections"]},
    {"id": "spanner", "name": "Spanner", "category": "Databases", "icon": "database",
     "color": "#1a73e8", "tagline": "Globally distributed, strongly consistent relational database.",
     "subLinks": ["Instances", "Databases", "Backups"]},
    {"id": "firestore", "name": "Firestore", "category": "Databases", "icon": "local_fire_department",
     "color": "#1a73e8", "tagline": "Serverless NoSQL document database with real-time sync and offline support.",
     "subLinks": ["Databases", "Indexes", "Backups"]},
    {"id": "bigtable", "name": "Bigtable", "category": "Databases", "icon": "table_chart",
     "color": "#1a73e8", "tagline": "Petabyte-scale, low-latency NoSQL database for analytics and ML.",
     "subLinks": ["Instances", "Tables", "Backups"]},
    {"id": "memorystore", "name": "Memorystore", "category": "Databases", "icon": "memory",
     "color": "#1a73e8", "tagline": "Fully managed Redis and Memcached for sub-millisecond caching.",
     "subLinks": ["Redis", "Memcached", "Instances"]},
    {"id": "alloydb", "name": "AlloyDB", "category": "Databases", "icon": "database",
     "color": "#1a73e8", "tagline": "PostgreSQL-compatible database for demanding enterprise workloads.",
     "subLinks": ["Clusters", "Instances", "Backups"]},
    {"id": "vertexai", "name": "Vertex AI", "category": "Artificial Intelligence", "icon": "psychology",
     "color": "#1a73e8", "tagline": "Unified AI platform for Gemini models, Model Garden, Agent Builder, and custom ML pipelines.",
     "subLinks": ["Model Garden", "Vertex AI Studio", "Agent Builder", "Online Prediction", "Pipelines"]},
    {"id": "vpc", "name": "VPC Network", "category": "Networking", "icon": "lan",
     "color": "#1a73e8", "tagline": "Global software-defined Virtual Private Cloud with subnets, firewall policies, and peering.",
     "subLinks": ["VPC Networks", "Firewall Policies", "IP Addresses", "Routes", "Cloud NAT"]},
    {"id": "dns", "name": "Cloud DNS", "category": "Networking", "icon": "dns",
     "color": "#1a73e8", "tagline": "Reliable, resilient, low-latency DNS serving from Google's global network.",
     "subLinks": ["Zones", "Records", "Policies"]},
    {"id": "loadbalancing", "name": "Load Balancing", "category": "Networking", "icon": "balance",
     "color": "#1a73e8", "tagline": "Global and regional load balancing with autoscaling and health checks.",
     "subLinks": ["Load Balancers", "Backend Services", "Frontend"]},
    {"id": "cdn", "name": "Cloud CDN", "category": "Networking", "icon": "public",
     "color": "#1a73e8", "tagline": "Content delivery at Google's edge for fast, global web performance.",
     "subLinks": ["CDN", "Cache", "Origins"]},
    {"id": "armor", "name": "Cloud Armor", "category": "Networking", "icon": "security",
     "color": "#1a73e8", "tagline": "DDoS protection and web application firewall at global scale.",
     "subLinks": ["Security Policies", "Threat Intelligence", "Rules"]},
    {"id": "vpn", "name": "Cloud VPN", "category": "Networking", "icon": "vpn_lock",
     "color": "#1a73e8", "tagline": "Secure IPsec connectivity between networks over the internet.",
     "subLinks": ["VPN Tunnels", "Gateways", "Peerings"]},
    {"id": "router", "name": "Cloud Router", "category": "Networking", "icon": "router",
     "color": "#1a73e8", "tagline": "Dynamic routing for hybrid and multi-cloud connectivity.",
     "subLinks": ["Cloud Routers", "BGP Sessions", "NAT"]},
    {"id": "interconnect", "name": "Interconnect", "category": "Networking", "icon": "cable",
     "color": "#1a73e8", "tagline": "Dedicated private connectivity between on-prem and Google Cloud.",
     "subLinks": ["Interconnects", "Attachments", "Locations"]},
    {"id": "iam", "name": "IAM & Admin", "category": "Security", "icon": "admin_panel_settings",
     "color": "#1a73e8", "tagline": "Fine-grained identity, access control, service accounts, and organization policies.",
     "subLinks": ["IAM", "Service Accounts", "Organization Policies", "Audit Logs"]},
    {"id": "secretmanager", "name": "Secret Manager", "category": "Security", "icon": "key",
     "color": "#1a73e8", "tagline": "Secure storage and access for API keys, passwords, and certificates.",
     "subLinks": ["Secrets", "Versions", "Access"]},
    {"id": "kms", "name": "Cloud KMS", "category": "Security", "icon": "lock",
     "color": "#1a73e8", "tagline": "Cloud-hosted key management for encryption across services.",
     "subLinks": ["Key Rings", "Keys", "Versions"]},
    {"id": "artifactregistry", "name": "Artifact Registry", "category": "Developer Tools", "icon": "inventory_2",
     "color": "#1a73e8", "tagline": "Universal package and container image management.",
     "subLinks": ["Repositories", "Images", "Packages"]},
    {"id": "cloudbuild", "name": "Cloud Build", "category": "Developer Tools", "icon": "build",
     "color": "#1a73e8", "tagline": "Serverless CI/CD builds for containers and artifacts.",
     "subLinks": ["Builds", "Triggers", "Repositories"]},
    {"id": "clouddeploy", "name": "Cloud Deploy", "category": "Developer Tools", "icon": "deployed_code",
     "color": "#1a73e8", "tagline": "Fully managed continuous delivery to GKE and Cloud Run.",
     "subLinks": ["Delivery Pipelines", "Targets", "Releases"]},
    {"id": "apis", "name": "APIs & Services", "category": "Developer Tools", "icon": "api",
     "color": "#1a73e8", "tagline": "Enable APIs, manage credentials, quotas, and OAuth consent.",
     "subLinks": ["Enabled APIs", "Credentials", "OAuth Consent", "Quotas"]},
    {"id": "endpoints", "name": "Cloud Endpoints", "category": "Developer Tools", "icon": "settings_ethernet",
     "color": "#1a73e8", "tagline": "API management and monitoring for OpenAPI and gRPC services.",
     "subLinks": ["Endpoints", "Services", "Deployments"]},
    {"id": "apigateway", "name": "API Gateway", "category": "Developer Tools", "icon": "gate",
     "color": "#1a73e8", "tagline": "Fully managed gateway for serverless API backends.",
     "subLinks": ["Gateways", "APIs", "Configs"]},
    {"id": "scheduler", "name": "Cloud Scheduler", "category": "Developer Tools", "icon": "schedule",
     "color": "#1a73e8", "tagline": "Fully managed cron job service for scheduled tasks.",
     "subLinks": ["Jobs", "Triggers"]},
    {"id": "tasks", "name": "Cloud Tasks", "category": "Developer Tools", "icon": "task_alt",
     "color": "#1a73e8", "tagline": "Asynchronous task queues for distributed applications.",
     "subLinks": ["Queues", "Tasks"]},
    {"id": "workflows", "name": "Workflows", "category": "Developer Tools", "icon": "account_tree",
     "color": "#1a73e8", "tagline": "Serverless orchestration for multi-step services and APIs.",
     "subLinks": ["Workflows", "Executions"]},
    {"id": "eventarc", "name": "Eventarc", "category": "Developer Tools", "icon": "bolt",
     "color": "#1a73e8", "tagline": "Event-driven routing from sources to Cloud Run and GKE.",
     "subLinks": ["Triggers", "Channels", "Providers"]},
    {"id": "logging", "name": "Cloud Logging", "category": "Operations", "icon": "description",
     "color": "#1a73e8", "tagline": "Unified log management, analysis, and routing.",
     "subLinks": ["Logs Explorer", "Log Router", "Sinks", "Buckets"]},
    {"id": "monitoring", "name": "Cloud Monitoring", "category": "Operations", "icon": "monitoring",
     "color": "#1a73e8", "tagline": "Full-stack observability with metrics, dashboards, and alerts.",
     "subLinks": ["Dashboards", "Alerting", "Uptime Checks", "Metrics"]},
    {"id": "trace", "name": "Cloud Trace", "category": "Operations", "icon": "timeline",
     "color": "#1a73e8", "tagline": "Distributed tracing and latency analysis for microservices.",
     "subLinks": ["Traces", "SLOs", "Analysis"]},
    {"id": "errorreporting", "name": "Error Reporting", "category": "Operations", "icon": "bug_report",
     "color": "#1a73e8", "tagline": "Real-time error aggregation and alerting for running services.",
     "subLinks": ["Errors", "Alerts"]},
    {"id": "profiler", "name": "Cloud Profiler", "category": "Operations", "icon": "query_stats",
     "color": "#1a73e8", "tagline": "Continuous CPU and memory profiling for production applications.",
     "subLinks": ["Profiles", "Deployments"]},
    {"id": "assetinventory", "name": "Cloud Asset Inventory", "category": "Management", "icon": "account_balance",
     "color": "#1a73e8", "tagline": "Metadata inventory and history for all cloud resources.",
     "subLinks": ["Assets", "Feeds", "History"]},
    {"id": "resourcemanager", "name": "Resource Manager", "category": "Management", "icon": "corporate_fare",
     "color": "#1a73e8", "tagline": "Organize projects with folders, organizations, and policies.",
     "subLinks": ["Projects", "Folders", "Organizations"]},
    {"id": "quotas", "name": "Quotas", "category": "Management", "icon": "rule",
     "color": "#1a73e8", "tagline": "View and manage resource quotas across services.",
     "subLinks": ["Quotas", "Requests"]},
    {"id": "support", "name": "Support", "category": "Management", "icon": "support_agent",
     "color": "#1a73e8", "tagline": "Get help from Google Cloud support and community.",
     "subLinks": ["Cases", "Community", "Documentation"]},
    {"id": "marketplace", "name": "Marketplace", "category": "Management", "icon": "storefront",
     "color": "#1a73e8", "tagline": "Deploy production-ready solutions and third-party software.",
     "subLinks": ["Marketplace", "Deployments"]},
    {"id": "cloudshell", "name": "Cloud Shell", "category": "Management", "icon": "terminal",
     "color": "#1a73e8", "tagline": "Browser-based terminal with gcloud, kubectl, and the simulator API.",
     "subLinks": ["Sessions", "Terminal"]},
    {"id": "simulator", "name": "GCP-Podman Simulator", "category": "Management", "icon": "tune",
     "color": "#34a853", "tagline": "Administer the simulator itself: host agent, control loop, state, and live logs.",
     "subLinks": ["Overview", "Agent Control", "Logs"]},
    {"id": "billing", "name": "Billing", "category": "Management", "icon": "payments",
     "color": "#1a73e8", "tagline": "Real-time cloud cost management, budgets, alerts, and FinOps optimization.",
     "subLinks": ["Overview", "Cost Table", "Budgets & Alerts", "Pricing Calculator"]},
]


@app.route("/api/v1/services")
def services():
    return jsonify(GCP_SERVICES)


@app.route("/")
def index():
    return send_from_directory("static", "gcp_console_interactive_replica.html")


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 8080)))
