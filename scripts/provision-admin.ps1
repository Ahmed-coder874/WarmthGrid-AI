param(
  [Parameter(Mandatory = $true)]
  [ValidateNotNullOrEmpty()]
  [string]$UserPoolId,

  [Parameter(Mandatory = $true)]
  [ValidateNotNullOrEmpty()]
  [string]$Username
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

if (-not (Get-Command aws -ErrorAction SilentlyContinue)) {
  throw 'AWS CLI was not found. Install it and configure an authorized AWS administrator profile.'
}

Write-Host "Verifying the specified existing Cognito user in pool $UserPoolId..."
$existingUsername = & aws cognito-idp admin-get-user --no-cli-pager --user-pool-id $UserPoolId --username $Username --query Username --output text
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($existingUsername) -or $existingUsername -eq 'None') {
  throw 'The specified Cognito user could not be verified. No group change was attempted.'
}

$groupName = 'Admins'
Write-Host "Verifying the existing $groupName Cognito group..."
$existingGroup = & aws cognito-idp get-group --no-cli-pager --user-pool-id $UserPoolId --group-name $groupName --query 'Group.GroupName' --output text
if ($LASTEXITCODE -ne 0 -or $existingGroup -ne $groupName) {
  throw "Cognito group $groupName was not found. No group change was attempted. Deploy the configured Amplify auth resource first, if required."
}

Write-Host "Adding explicitly specified user '$existingUsername' to $groupName..."
& aws cognito-idp admin-add-user-to-group --no-cli-pager --user-pool-id $UserPoolId --username $existingUsername --group-name $groupName
if ($LASTEXITCODE -ne 0) {
  throw 'Cognito group assignment failed. Review AWS CLI output and caller permissions.'
}

Write-Host 'Admin group assignment completed. The user must sign out and sign in again for refreshed group claims.'
