const os = require("os");

function getLocalIp() {
  const interfaces = os.networkInterfaces();

  // 1. First prioritize active Wi-Fi or physical Ethernet interface
  for (const [name, addrs] of Object.entries(interfaces)) {
    if (/wi-?fi|wlan|ethernet/i.test(name) && !/virtual|vbox|vmware|vethernet/i.test(name)) {
      for (const iface of addrs) {
        if (
          iface.family === "IPv4" &&
          !iface.internal &&
          !iface.address.startsWith("192.168.56.") &&
          !iface.address.startsWith("192.168.137.")
        ) {
          return iface.address;
        }
      }
    }
  }

  // 2. Next, check any non-virtual IPv4 interface
  for (const [name, addrs] of Object.entries(interfaces)) {
    if (/virtual|vbox|vmware|vethernet/i.test(name)) continue;
    for (const iface of addrs) {
      if (
        iface.family === "IPv4" &&
        !iface.internal &&
        !iface.address.startsWith("192.168.56.") &&
        !iface.address.startsWith("192.168.137.")
      ) {
        return iface.address;
      }
    }
  }

  // 3. Fallback to Windows hotspot adapter if active
  for (const [name, addrs] of Object.entries(interfaces)) {
    for (const iface of addrs) {
      if (iface.family === "IPv4" && !iface.internal && iface.address.startsWith("192.168.137.")) {
        return iface.address;
      }
    }
  }

  return "localhost";
}

module.exports = getLocalIp;
