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
INSTANCES_DIR = os.path.join(STATE_DIR, "instances")
BUCKETS_DIR = os.path.join(STATE_DIR, "buckets")
NETWORKS_DIR = os.path.join(STATE_DIR, "networks")
PENDING_DIR = os.path.join(STATE_DIR, "pending")

for d in [INSTANCES_DIR, BUCKETS_DIR, NETWORKS_DIR, PENDING_DIR]:
    os.makedirs(d, exist_ok=True)


def _read_json(path, default=None):
    try:
        with open(path, "r") as f:
            return json.load(f)
    except FileNotFoundError:
        return default


def _write_json(path, data):
    with open(path, "w") as f:
        json.dump(data, f, indent=2, default=str)


def _now_iso():
    return datetime.now(timezone.utc).isoformat()


@app.before_request
def _log_request():
    print(f"[REQ] {request.method} {request.path}", flush=True)


# ---------------------------------------------------------------------------
# Autenticacao / Projetos (compatibilidade com gcloud auth)
# ---------------------------------------------------------------------------

@app.route("/auth/v1/oauth2/token", methods=["POST"])
def oauth_token():
    return jsonify({
        "access_token": "simulator-token-" + str(uuid.uuid4()),
        "expires_in": 3600,
        "token_type": "Bearer",
    })


@app.route("/cloudresourcemanager/v1/projects", methods=["GET"])
@app.route("/cloudresourcemanager/v1/projects/<project>", methods=["GET"])
def crm_projects(project=None):
    if project:
        return jsonify({
            "name": f"projects/{project}",
            "projectId": project,
            "projectNumber": PROJECT_NUMBER,
            "displayName": PROJECT_NAME,
            "state": "ACTIVE",
        })
    return jsonify({
        "projects": [{
            "name": f"projects/{PROJECT_ID}",
            "projectId": PROJECT_ID,
            "projectNumber": PROJECT_NUMBER,
            "displayName": PROJECT_NAME,
            "state": "ACTIVE",
        }]
    })


# ---------------------------------------------------------------------------
# Compute Engine - instancias reais via agente
# ---------------------------------------------------------------------------

@app.route("/compute/v1/projects/<project>/aggregated/instances", methods=["GET"])
def compute_instances_aggregated(project):
    """Lista instancias agregadas por zona (formato real da API GCP)."""
    instances_by_zone = {}
    for entry in os.listdir(INSTANCES_DIR):
        if not entry.endswith(".json"):
            continue
        data = _read_json(os.path.join(INSTANCES_DIR, entry), {})
        if not data:
            continue
        zone = data.get("zone", "us-central1-a")
        if zone not in instances_by_zone:
            instances_by_zone[zone] = {"instances": []}
        instances_by_zone[zone]["instances"].append({
            "kind": "compute#instance",
            "id": data.get("id", str(uuid.uuid4())),
            "name": data.get("name", entry.replace(".json", "")),
            "zone": zone,
            "machineType": data.get("machine", "e2-medium"),
            "status": data.get("status", "PROVISIONING"),
            "networkInterfaces": [{"accessConfigs": [{"natIP": data.get("externalIp")}]}],
            "selfLink": f"https://www.googleapis.com/compute/v1/projects/{project}/zones/{zone}/instances/{data.get('name', entry.replace('.json', ''))}",
        })
    return jsonify({"items": instances_by_zone})


@app.route("/compute/v1/projects/<project>/zones/<zone>/instances", methods=["POST"])
def compute_create_instance(project, zone):
    """Solicita criacao de instancia REAL (escreve pending para o agente)."""
    body = request.get_json(silent=True) or {}
    name = body.get("name", f"vm-{uuid.uuid4().hex[:8]}")
    machine = body.get("machineType", "e2-medium")
    image = body.get("image", "debian:12")

    request_id = uuid.uuid4().int >> 64
    _write_json(os.path.join(PENDING_DIR, f"{request_id}.json"), {
        "id": str(request_id),
        "action": "create_instance",
        "name": name,
        "zone": zone,
        "machineType": machine,
        "image": image,
        "project": project,
        "created": _now_iso(),
        "status": "pending",
    })

    # Estado inicial
    _write_json(os.path.join(INSTANCES_DIR, f"{name}.json"), {
        "id": str(request_id),
        "name": name,
        "container": f"gcp-vm-{name}",
        "zone": zone,
        "machine": machine,
        "image": image,
        "created": _now_iso(),
        "status": "PROVISIONING",
    })

    return jsonify({
        "kind": "compute#operation",
        "id": request_id,
        "name": name,
        "status": "RUNNING",
        "targetLink": f"https://www.googleapis.com/compute/v1/projects/{project}/zones/{zone}/instances/{name}",
    }), 200


@app.route("/compute/v1/projects/<project>/zones/<zone>/instances/<instance_name>", methods=["DELETE"])
def compute_delete_instance(project, zone, instance_name):
    """Solicita deletar instancia REAL (escreve pending para o agente)."""
    request_id = uuid.uuid4().int >> 64
    _write_json(os.path.join(PENDING_DIR, f"{request_id}.json"), {
        "id": str(request_id),
        "action": "delete_instance",
        "name": instance_name,
        "zone": zone,
        "project": project,
        "created": _now_iso(),
        "status": "pending",
    })
    state_path = os.path.join(INSTANCES_DIR, f"{instance_name}.json")
    if os.path.exists(state_path):
        os.remove(state_path)
    return jsonify({"kind": "compute#operation", "id": request_id, "status": "DONE"})


# ---------------------------------------------------------------------------
# Operacoes (gcloud faz polling apos criar/deletar)
# ---------------------------------------------------------------------------

@app.route("/compute/v1/projects/<project>/zones/<zone>/operations/<operation>", methods=["GET"])
def compute_get_operation(project, zone, operation):
    return jsonify({
        "kind": "compute#operation",
        "id": operation,
        "name": operation,
        "status": "DONE",
        "selfLink": f"https://www.googleapis.com/compute/v1/projects/{project}/zones/{zone}/operations/{operation}",
    })


@app.route("/compute/v1/projects/<project>/global/operations/<operation>", methods=["GET"])
def compute_get_global_operation(project, operation):
    return jsonify({
        "kind": "compute#operation",
        "id": operation,
        "name": operation,
        "status": "DONE",
        "selfLink": f"https://www.googleapis.com/compute/v1/projects/{project}/global/operations/{operation}",
    })


# ---------------------------------------------------------------------------
# Cloud Storage - buckets reais em disco
# ---------------------------------------------------------------------------

@app.route("/storage/v1/b", methods=["GET"])
@app.route("/storage/v1/projects/<project>/buckets", methods=["GET"])
def storage_list_buckets(project=None):
    buckets = []
    for entry in os.listdir(BUCKETS_DIR):
        p = os.path.join(BUCKETS_DIR, entry)
        if os.path.isdir(p):
            meta = _read_json(os.path.join(p, "meta.json"), {})
            buckets.append({
                "kind": "storage#bucket",
                "id": entry,
                "name": entry,
                "selfLink": f"https://www.googleapis.com/storage/v1/b/{entry}",
                "location": meta.get("location", "US"),
                "storageClass": meta.get("storageClass", "STANDARD"),
                "created": meta.get("created", _now_iso()),
            })
    return jsonify({"items": buckets})


@app.route("/storage/v1/b", methods=["POST"])
@app.route("/storage/v1/projects/<project>/buckets", methods=["POST"])
def storage_create_bucket(project=None):
    body = request.get_json(silent=True) or {}
    name = body.get("name")
    if not name:
        return jsonify({"error": "nome do bucket e obrigatorio"}), 400
    bucket_dir = os.path.join(BUCKETS_DIR, name)
    if os.path.exists(bucket_dir):
        return jsonify({"error": "bucket ja existe"}), 409
    os.makedirs(bucket_dir, exist_ok=True)
    _write_json(os.path.join(bucket_dir, "meta.json"), {
        "name": name, "location": body.get("location", "US"),
        "storageClass": body.get("storageClass", "STANDARD"),
        "created": _now_iso(),
    })
    return jsonify({
        "kind": "storage#bucket",
        "id": name,
        "name": name,
        "selfLink": f"https://www.googleapis.com/storage/v1/b/{name}",
    }), 200


@app.route("/storage/v1/b/<bucket_name>/o", methods=["GET"])
def storage_list_objects(bucket_name):
    bucket_dir = os.path.join(BUCKETS_DIR, bucket_name)
    if not os.path.isdir(bucket_dir):
        abort(404)
    objects = []
    for entry in os.listdir(bucket_dir):
        if entry == "meta.json":
            continue
        p = os.path.join(bucket_dir, entry)
        objects.append({
            "kind": "storage#object",
            "name": entry,
            "bucket": bucket_name,
            "size": os.path.getsize(p) if os.path.isfile(p) else 0,
        })
    return jsonify({"items": objects})


@app.route("/storage/v1/b/<bucket_name>/o/<object_name>", methods=["POST"])
def storage_upload_object(bucket_name, object_name):
    bucket_dir = os.path.join(BUCKETS_DIR, bucket_name)
    if not os.path.isdir(bucket_dir):
        abort(404)
    data = request.get_data()
    with open(os.path.join(bucket_dir, object_name), "wb") as f:
        f.write(data)
    return jsonify({"kind": "storage#object", "name": object_name, "bucket": bucket_name}), 200


# ---------------------------------------------------------------------------
# VPC / Redes (reais via podman network ls lidas pelo agente)
# ---------------------------------------------------------------------------

@app.route("/compute/v1/projects/<project>/global/networks", methods=["GET"])
def compute_networks(project):
    networks = []
    for entry in os.listdir(NETWORKS_DIR):
        p = os.path.join(NETWORKS_DIR, entry)
        if os.path.isdir(p):
            meta = _read_json(os.path.join(p, "meta.json"), {})
            networks.append({
                "kind": "compute#network",
                "id": meta.get("id", str(uuid.uuid4())),
                "name": entry,
                "selfLink": f"https://www.googleapis.com/compute/v1/projects/{project}/global/networks/{entry}",
                "autoCreateSubnetworks": meta.get("autoCreateSubnetworks", True),
            })
    # Sempre incluir a rede gcp-net se existir no estado
    gcp_net_path = os.path.join(NETWORKS_DIR, "gcp-net")
    if not any(n["name"] == "gcp-net" for n in networks):
        networks.append({
            "kind": "compute#network",
            "id": "gcp-net",
            "name": "gcp-net",
            "selfLink": f"https://www.googleapis.com/compute/v1/projects/{project}/global/networks/gcp-net",
            "autoCreateSubnetworks": True,
        })
    return jsonify({"items": networks})


# ---------------------------------------------------------------------------
# GKE
# ---------------------------------------------------------------------------

@app.route("/container/v1/projects/<project>/locations/<location>/clusters", methods=["GET"])
def container_list_clusters(project, location):
    clusters = []
    # Lê clusters do estado (criados via agente)
    for entry in os.listdir(INSTANCES_DIR):
        if not entry.endswith(".json"):
            continue
        data = _read_json(os.path.join(INSTANCES_DIR, entry), {})
        if data.get("type") == "gke-cluster":
            clusters.append({
                "name": data.get("name", entry.replace(".json", "")),
                "status": data.get("status", "RUNNING"),
                "location": data.get("location", location),
            })
    return jsonify({"clusters": clusters})


@app.route("/container/v1/projects/<project>/locations/<location>/clusters", methods=["POST"])
def container_create_cluster(project, location):
    body = request.get_json(silent=True) or {}
    name = body.get("name", f"gke-{uuid.uuid4().hex[:8]}")
    request_id = uuid.uuid4().int >> 64
    _write_json(os.path.join(PENDING_DIR, f"{request_id}.json"), {
        "id": str(request_id),
        "action": "create_gke_cluster",
        "name": name,
        "location": location,
        "project": project,
        "created": _now_iso(),
        "status": "pending",
    })
    _write_json(os.path.join(INSTANCES_DIR, f"{name}.json"), {
        "id": str(request_id),
        "name": name,
        "type": "gke-cluster",
        "location": location,
        "created": _now_iso(),
        "status": "PROVISIONING",
    })
    return jsonify({"name": name, "status": "PROVISIONING", "location": location}), 200


# ---------------------------------------------------------------------------
# IAM
# ---------------------------------------------------------------------------

@app.route("/iam/v1/projects/<project>/serviceAccounts", methods=["GET"])
def iam_service_accounts(project):
    return jsonify({"accounts": []})


# ---------------------------------------------------------------------------
# Health / Versao
# ---------------------------------------------------------------------------

@app.route("/health")
def health():
    return jsonify({"status": "healthy", "version": VERSION, "service": "gcp-sim-web", "mock": False})


@app.route("/api/v1/version")
def version():
    return jsonify({"version": VERSION, "project": PROJECT_NAME, "projectId": PROJECT_ID,
                    "projectNumber": PROJECT_NUMBER, "region": REGION, "networkCidr": NETWORK_CIDR, "mock": False})


# ---------------------------------------------------------------------------
# Catalogo de servicos (para GUI existente)
# ---------------------------------------------------------------------------

GCP_SERVICES = [
    {"id": "dashboard", "name": "Cloud Overview", "category": "Management", "icon": "dashboard",
     "color": "#1a73e8", "tagline": "Unified project health, resource inventory, billing summary, and active APIs.",
     "subLinks": ["Dashboard", "Activity", "Recommendations"]},
    {"id": "compute", "name": "Compute Engine", "category": "Compute", "icon": "dns",
     "color": "#1a73e8", "tagline": "High-performance, scalable virtual machines running in Google's global data centers.",
     "subLinks": ["VM Instances", "Instance Templates", "Machine Images", "Disks & Snapshots"]},
    {"id": "gke", "name": "Kubernetes Engine (GKE)", "category": "Compute", "icon": "hub",
     "color": "#1a73e8", "tagline": "Enterprise-grade managed Kubernetes with Autopilot and Standard modes.",
     "subLinks": ["Clusters", "Workloads", "Services & Ingress", "Fleet Management"]},
    {"id": "cloudrun", "name": "Cloud Run", "category": "Compute", "icon": "rocket_launch",
     "color": "#1a73e8", "tagline": "Fully managed serverless platform for containerized apps and jobs that scale to zero.",
     "subLinks": ["Services", "Jobs", "Worker Pools", "Integrations"]},
    {"id": "storage", "name": "Cloud Storage", "category": "Storage", "icon": "folder_special",
     "color": "#1a73e8", "tagline": "Unified, durable, globally accessible object storage for exabytes of unstructured data.",
     "subLinks": ["Buckets", "Transfer Service", "Storage Insights", "HMAC Keys"]},
    {"id": "bigquery", "name": "BigQuery", "category": "Data & Analytics", "icon": "analytics",
     "color": "#1a73e8", "tagline": "Serverless, AI-ready enterprise data warehouse with built-in BigQuery ML and BI Engine.",
     "subLinks": ["BigQuery Studio", "Data Transfers", "Scheduled Queries", "Capacity Management"]},
    {"id": "vertexai", "name": "Vertex AI", "category": "Artificial Intelligence", "icon": "psychology",
     "color": "#1a73e8", "tagline": "Unified AI platform for Gemini models, Model Garden, Agent Builder, and custom ML pipelines.",
     "subLinks": ["Model Garden", "Vertex AI Studio", "Agent Builder", "Online Prediction", "Pipelines"]},
    {"id": "vpc", "name": "VPC Network", "category": "Networking", "icon": "lan",
     "color": "#1a73e8", "tagline": "Global software-defined Virtual Private Cloud with subnets, firewall policies, and peering.",
     "subLinks": ["VPC Networks", "Firewall Policies", "IP Addresses", "Routes", "Cloud NAT"]},
    {"id": "iam", "name": "IAM & Admin", "category": "Management", "icon": "admin_panel_settings",
     "color": "#1a73e8", "tagline": "Fine-grained identity, access control, service accounts, and organization policies.",
     "subLinks": ["IAM", "Service Accounts", "Organization Policies", "Audit Logs"]},
    {"id": "billing", "name": "Billing", "category": "Management", "icon": "payments",
     "color": "#1a73e8", "tagline": "Real-time cloud cost management, budgets, alerts, and FinOps optimization.",
     "subLinks": ["Overview", "Cost Table", "Budgets & Alerts", "Pricing Calculator"]},
]


@app.route("/api/v1/services")
def services():
    return jsonify(GCP_SERVICES)


# ---------------------------------------------------------------------------
# GUI
# ---------------------------------------------------------------------------

@app.route("/")
def index():
    return send_from_directory("static", "gcp_console_interactive_replica.html")


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 8080)))
