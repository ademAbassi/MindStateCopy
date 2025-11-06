# scripts/create-keycloak-db.ps1
$namespace = "mindstate-ai"
$postgresPod = kubectl get pod -n $namespace --selector=app=postgres -o jsonpath="{.items[0].metadata.name}"

if (-not $postgresPod) {
    Write-Error "Pod Postgres non trouvé dans le namespace $namespace"
    exit 1
}

Write-Host "Pod Postgres trouvé : $postgresPod"
Write-Host "Création de la base 'keycloak'..."

kubectl exec -n $namespace $postgresPod -- psql -U postgres -c "CREATE DATABASE keycloak;"

if ($LASTEXITCODE -eq 0) {
    Write-Host "Base 'keycloak' créée avec succès !" -ForegroundColor Green
} else {
    Write-Error "Échec de la création de la base"
}