#!/bin/bash
# Create an Ubuntu 24.04 cloud-init template on Proxmox. Runs ON the Proxmox
# host as root; normally started from the Mac by run.sh (values from site.yaml).
# Only needed once; the Pulumi projects full-clone this template.
#
#   create-cloud-template.sh --vmid N --name NAME --storage STORE --bridge BR \
#       --image-url URL [--protected "100 101 ..."]
set -euo pipefail

VMID='' NAME='' STORAGE='' BRIDGE='' IMAGE_URL='' PROTECTED=''
while [ $# -gt 0 ]; do
  case "$1" in
    --vmid) VMID=$2 ;; --name) NAME=$2 ;; --storage) STORAGE=$2 ;; --bridge) BRIDGE=$2 ;;
    --image-url) IMAGE_URL=$2 ;; --protected) PROTECTED=$2 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
  shift 2
done
for v in VMID NAME STORAGE BRIDGE IMAGE_URL; do
  [ -n "${!v}" ] || { echo "missing argument for $v (see usage at the top)" >&2; exit 2; }
done
IMAGE_PATH="/var/lib/vz/template/iso/$(basename "$IMAGE_URL")"

for p in $PROTECTED; do
  if [ "$p" = "$VMID" ]; then echo "VMID $VMID is protected (an original VM); refusing." >&2; exit 1; fi
done

# Check if the VMID is already in use
if qm status "$VMID" &>/dev/null; then
  echo "VM $VMID already exists. Destroy it first if you want to recreate."
  exit 1
fi

# Check if the image exists
if [ ! -f "$IMAGE_PATH" ]; then
  echo "Cloud image not found at $IMAGE_PATH"
  echo "Download it first:"
  echo "  wget -P /var/lib/vz/template/iso/ $IMAGE_URL"
  exit 1
fi

echo "Creating template VM $VMID ($NAME)..."
qm create "$VMID" \
  --name "$NAME" \
  --memory 2048 \
  --cores 2 \
  --cpu cputype=host \
  --net0 "virtio,bridge=$BRIDGE" \
  --scsihw virtio-scsi-pci \
  --agent enabled=1

echo "Importing cloud image..."
qm importdisk "$VMID" "$IMAGE_PATH" "$STORAGE"

echo "Attaching disk and configuring boot..."
qm set "$VMID" \
  --scsi0 "${STORAGE}:vm-${VMID}-disk-0" \
  --ide2 "${STORAGE}:cloudinit" \
  --boot c --bootdisk scsi0 \
  --serial0 socket \
  --vga serial0

echo "Converting to template..."
qm template "$VMID"

echo
echo "Template $VMID ($NAME) created."
