"use client";

import { useEffect } from "react";

/**
 * Injects the AMap security key used by the map SDK.
 *
 * The key is read from env and only set when present, so builds without it do
 * not install a bogus global. The previous version hardcoded a key here and
 * logged a success message to the console on every load.
 */
declare global {
  interface Window {
    _AMapSecurityConfig?: { securityJsCode: string };
  }
}

export default function AMapRegistry() {
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_AMAP_SECURITY_KEY;
    if (!key) return;
    window._AMapSecurityConfig = { securityJsCode: key };
  }, []);

  return null;
}
