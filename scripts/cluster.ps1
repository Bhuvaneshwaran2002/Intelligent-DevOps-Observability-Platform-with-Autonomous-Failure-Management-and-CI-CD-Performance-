param([switch]$ClusterFaults)
$ErrorActionPreference='Stop'
$context=kubectl config current-context
if($LASTEXITCODE -or $context -ne 'docker-desktop'){throw 'Only docker-desktop is allowed by this local installer'}
if(!(Test-Path .env)){throw 'Generate .env before installing'}
helm lint infrastructure/helm -n observer-demo
if($LASTEXITCODE){throw 'Helm lint failed'}
$flag=$ClusterFaults.IsPresent.ToString().ToLowerInvariant()
function Invoke-LabKubectl {kubectl -n observer-demo @args; if($LASTEXITCODE){throw 'kubectl failed'}}
kubectl create namespace observer-demo
if($LASTEXITCODE){throw 'Use a fresh isolated cluster namespace'}
Invoke-LabKubectl create secret generic lab --from-env-file=.env
Invoke-LabKubectl create configmap prometheus --from-file=config.yml=infrastructure/prometheus/config.yml
Invoke-LabKubectl create configmap alloy --from-file=infrastructure/alloy/config.alloy
helm install lab infrastructure/helm -n observer-demo --set "clusterFaults=$flag" --wait --timeout 12m
if($LASTEXITCODE){throw "Installation failed. Inspect resources in observer-demo."}
