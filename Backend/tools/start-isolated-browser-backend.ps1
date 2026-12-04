$ErrorActionPreference = 'Stop'
# Dedicated loopback fixture. Never imports .env or connects to an existing application database.
$previous = @{}
$names = @('GROUPIA_JWT_SECRET_BASE64', 'GROUPIA_REFRESH_TOKEN_PEPPER_BASE64', 'GROUPIA_AUTH_ALLOWED_ORIGINS', 'GROUPIA_AUTH_COOKIE_SECURE')
foreach ($name in $names) { $previous[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
$taskExitCode = 1
Push-Location (Join-Path $PSScriptRoot '..')
try {
    $env:GROUPIA_JWT_SECRET_BASE64 = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
    $env:GROUPIA_REFRESH_TOKEN_PEPPER_BASE64 = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
    $env:GROUPIA_AUTH_ALLOWED_ORIGINS = 'http://127.0.0.1:4202'
    $env:GROUPIA_AUTH_COOKIE_SECURE = 'false'
    $fixtureArguments = @(
        '--spring.profiles.active=isolated-tests', '--server.port=8082', '--server.address=127.0.0.1',
        '--spring.docker.compose.enabled=false', '--groupia.media.enabled=false',
        '--groupia.payment.bictorys.enabled=false', '--groupia.payment.bictorys.payouts.enabled=false',
        '--groupia.payment.saspay.enabled=false', '--groupia.payment.saspay.history-audit.enabled=false',
        '--groupia.payment.saspay.incident-monitor.enabled=false', '--groupia.payment.saspay.incident-console.enabled=false',
        '--groupia.platform.admin.enabled=false', '--groupia.settlement.payouts.enabled=false',
        '--groupia.settlement.direct-payouts.enabled=false', '--groupia.settlement.saspay-payouts.enabled=false',
        '--groupia.notification.whatsapp.enabled=false', '--groupia.notification.whatsapp.otp-enabled=false',
        '--groupia.notification.whatsapp.links-enabled=false', '--groupia.customer-access.enabled=false',
        '--groupia.geoapify.enabled=false', '--groupia.events.recovery.enabled=false',
        '--groupia.ordering.expiration.enabled=false', '--groupia.payment.webhook-retry.enabled=false',
        '--groupia.subscription.bictorys-enabled=false', '--groupia.subscription.enforcement-enabled=true',
        '--groupia.direct-sales.payment-initiation.enabled=false', '--groupia.direct-sales.payment-obligation.auto-prepare.enabled=false',
        '--groupia.direct-sales.checkout.enabled=false', '--groupia.security.session.cookie-secure=false',
        '--groupia.security.session.allowed-origins=http://127.0.0.1:4202'
    )
    & .\mvnw.cmd spring-boot:test-run '-Dspring-boot.run.main-class=sn.groupia.TestGroupiaApplication' '-Dspring-boot.run.jvmArguments=-Dspring.devtools.restart.enabled=false' ("-Dspring-boot.run.arguments=" + ($fixtureArguments -join ' '))
    $taskExitCode = $LASTEXITCODE
} finally {
    foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name, $previous[$name], 'Process') }
    Pop-Location
}
exit $taskExitCode
