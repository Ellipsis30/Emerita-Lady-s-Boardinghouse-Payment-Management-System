const os = require("os");

function getLocalIp() {
  const interfaces = os.networkInterfaces();

  // 1. If Windows Mobile Hotspot is active, prioritize it (direct client connection without AP isolation / firewall issues)
  for (const name of Object.keys(interfaces)) {
    if (/hotspot|local area connection/i.test(name)) {
      for (const iface of interfaces[name]) {
        if (iface.family === "IPv4" && !iface.internal && iface.address.startsWith("192.168.137.")) {
          return iface.address;
        }
      }
    }
  }

  // 2. Standard Wi-Fi interface
  for (const name of Object.keys(interfaces)) {
    if (/wi-?fi|wlan/i.test(name)) {
      for (const iface of interfaces[name]) {
        if (iface.family === "IPv4" && !iface.internal) {
          return iface.address;
        }
      }
    }
  }

  // 3. Any other non-virtual adapter
  for (const name of Object.keys(interfaces)) {
    if (/virtual|vmware|vbox|vethernet/i.test(name)) continue;
    for (const iface of interfaces[name]) {
      if (iface.family === "IPv4" && !iface.internal && !iface.address.startsWith("192.168.56.")) {
        return iface.address;
      }
    }
  }

  return "localhost";
}

module.exports = getLocalIp;
