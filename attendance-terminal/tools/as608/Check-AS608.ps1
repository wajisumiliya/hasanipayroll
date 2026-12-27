# Read-only AS608 diagnostic. Windows PowerShell 5.1, no npm, Python or driver install.
# Only run against an AS608 connected via the vendor-approved serial interface.
$ErrorActionPreference = 'Stop'
$ports = @([System.IO.Ports.SerialPort]::GetPortNames() | Sort-Object)
if ($ports.Count -eq 0) { throw 'No COM ports found. Connect the AS608 through a compatible USB-to-TTL serial interface first.' }
Write-Host "Available serial ports: $($ports -join ', ')"
$chosen = (Read-Host 'Enter the COM port belonging to the AS608 USB serial adapter (example COM4)').Trim().ToUpperInvariant()
if ($chosen -notin $ports) { throw 'Selected COM port is not present.' }
$confirm = Read-Host 'Confirm this COM port is the AS608 sensor only. Type AS608'
if ($confirm -cne 'AS608') { throw 'Stopped; no serial command sent.' }

# EF01 packet: 32-bit default address; command packet; big endian length; checksum.
# Only READSYS and TEMPLATECOUNT are allowed; no enroll/delete/reset/config/set password.
function Invoke-ReadCommand([System.IO.Ports.SerialPort]$Port, [byte]$Command) {
    if ($Command -notin @(0x0F,0x1D)) { throw 'Read-only command allowlist violation.' }
    [byte[]]$packet=@(0xEF,0x01,0xFF,0xFF,0xFF,0xFF,0x01,0x00,0x03,$Command,0x00, (4+[int]$Command))
    $Port.DiscardInBuffer()
    $Port.Write($packet,0,$packet.Length)
    $read = {
        param([int]$Length)
        [byte[]]$buffer = New-Object byte[] $Length
        $offset=0
        while ($offset -lt $Length) { $offset += $Port.Read($buffer,$offset,$Length-$offset) }
        return ,$buffer
    }
    [byte[]]$header = & $read 9
    if ($header[0] -ne 0xEF -or $header[1] -ne 0x01 -or $header[6] -ne 0x07) { throw 'Invalid AS608 reply header.' }
    $length=([int]$header[7]*256)+[int]$header[8]
    if ($length -lt 3 -or $length -gt 64) { throw 'Invalid AS608 reply length.' }
    [byte[]]$payload = & $read $length
    $checksum=[int]$header[6]+[int]$header[7]+[int]$header[8]
    for($i=0;$i -lt $length-2;$i++){ $checksum += [int]$payload[$i] }
    if (($checksum -band 65535) -ne (([int]$payload[$length-2]*256)+[int]$payload[$length-1])) { throw 'Invalid AS608 reply checksum.' }
    if($payload[0] -ne 0){ throw ('AS608 rejected read-only command (code 0x{0:X2}). Check vendor interface or password requirements; no settings changed.' -f $payload[0]) }
    return ,$payload
}
function Word([byte[]]$Bytes,[int]$Offset) { return ([int]$Bytes[$Offset]*256)+[int]$Bytes[$Offset+1] }

$port = New-Object System.IO.Ports.SerialPort($chosen,57600,[System.IO.Ports.Parity]::None,8,[System.IO.Ports.StopBits]::One)
$port.ReadTimeout=2000; $port.WriteTimeout=2000; $port.Handshake=[System.IO.Ports.Handshake]::None
$port.DtrEnable=$false; $port.RtsEnable=$false
try {
    $port.Open()
    [byte[]]$info=Invoke-ReadCommand $port 0x0F
    if ($info.Length -ne 19) { throw 'Unexpected system parameter format. Obtain the exact AS608 module datasheet.' }
    $capacity=Word $info 5
    $security=Word $info 7
    if($capacity -lt 1 -or $security -lt 1 -or $security -gt 5){throw 'Unexpected system parameters; variant needs vendor verification.'}
    Write-Host "AS608 REPLY VERIFIED" -ForegroundColor Green
    Write-Host "COM port: $chosen"
    Write-Host "Baud: 57600"
    Write-Host "Reported template capacity: $capacity"
    Write-Host "Reported security level: $security"
    try {
        [byte[]]$count=Invoke-ReadCommand $port 0x1D
        if($count.Length -ne 5){throw 'Unexpected template count format.'}
        $used=Word $count 1
        if($used -gt $capacity){throw 'Template count exceeds reported capacity.'}
        Write-Host "Stored templates: $used"
        Write-Host "Maximum employees at two fingerprints each (before reservations): $([math]::Floor($capacity/2))"
    } catch { Write-Host "Template count unavailable: $($_.Exception.Message)" -ForegroundColor Yellow }
    Write-Host 'READ-ONLY HARDWARE CHECK COMPLETE. No fingerprints read, enrolled, deleted or sent to payroll.'
} finally {
    if($port.IsOpen){$port.Close()}
    $port.Dispose()
}
