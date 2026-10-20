import React from "react";

// Orbit Observability & Monitoring Client
let currentConfig = null;
let currentUser = null;
let currentTags = {};
let breadcrumbs = [];
let handlersInstalled = false;

function extractKeyFromDsn(dsn) {
  if (!dsn) return "";
  const parts = dsn.split("/").filter(Boolean);
  return parts[parts.length - 1] || dsn;
}

function resolveEndpoint(config) {
  if (config.endpoint) return config.endpoint.replace(/\/$/, "");
  if (typeof process !== "undefined" && process.env.NEXT_PUBLIC_ORBIT_ENDPOINT) {
    return process.env.NEXT_PUBLIC_ORBIT_ENDPOINT.replace(/\/$/, "");
  }
  // If DSN contains an actual host that is reachable (not mock ingest.orbit.dev)
  if (config.dsn && !config.dsn.includes("ingest.orbit.dev")) {
    try {
      const url = new URL(config.dsn);
      return `${url.protocol}//${url.host}`;
    } catch {
      // ignore
    }
  }
  // Default to local Orbit Core / Observability engine
  return "http://localhost:8000";
}

export function addBreadcrumb(crumb) {
  breadcrumbs.push({
    ...crumb,
    timestamp: new Date().toISOString(),
  });
  if (breadcrumbs.length > 50) {
    breadcrumbs = breadcrumbs.slice(-50);
  }
}

export function setUser(user) {
  currentUser = user;
}

export function setTag(key, value) {
  currentTags[key] = String(value);
}

export async function sendEvent(eventData) {
  if (!currentConfig) return;

  const endpoint = resolveEndpoint(currentConfig);
  const dsnKey = currentConfig.apiKey;
  if (!dsnKey) return;

  const payload = {
    event_id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    timestamp: new Date().toISOString(),
    environment: currentConfig.environment || "production",
    release: currentConfig.release || "1.0.0",
    user: currentUser || undefined,
    tags: Object.keys(currentTags).length > 0 ? currentTags : undefined,
    breadcrumbs: breadcrumbs.slice(-20),
    ...eventData,
  };

  try {
    // Post to Orbit error ingest endpoint (/ingest/{dsnKey})
    await fetch(`${endpoint}/ingest/${dsnKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    });
  } catch (err) {
    // Silent fail in background to avoid disrupting app
    if (process.env.NODE_ENV === "development") {
      console.debug("[Orbit] Ingestion notification:", err.message);
    }
  }
}

export async function captureException(errorLike, level = "error") {
  const error = errorLike instanceof Error ? errorLike : new Error(String(errorLike));
  
  addBreadcrumb({
    type: "error",
    category: "exception",
    message: error.message,
    level,
  });

  return sendEvent({
    type: error.name || "Error",
    message: error.message || String(error),
    level,
    stack: error.stack,
  });
}

export async function captureMessage(message, level = "info") {
  addBreadcrumb({
    type: "message",
    category: "log",
    message,
    level,
  });

  return sendEvent({
    type: "Message",
    message,
    level,
  });
}

export async function captureTrace(tracePayload) {
  if (!currentConfig) return;
  const endpoint = resolveEndpoint(currentConfig);
  const dsnKey = currentConfig.apiKey;
  if (!dsnKey) return;

  try {
    await fetch(`${endpoint}/api/v1/ingest/performance/${dsnKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...tracePayload,
        environment: currentConfig.environment || "production",
      }),
    });
  } catch {
    // silent
  }
}

function setupGlobalHandlers() {
  if (handlersInstalled || typeof window === "undefined") return;
  handlersInstalled = true;

  window.addEventListener("error", (event) => {
    void captureException(event.error || event.message);
  });

  window.addEventListener("unhandledrejection", (event) => {
    void captureException(event.reason || "Unhandled Promise Rejection");
  });
}

export function init(options = {}) {
  const dsn = options.dsn || (typeof process !== "undefined" ? process.env.NEXT_PUBLIC_ORBIT_DSN : "") || "";
  const apiKey = options.apiKey || extractKeyFromDsn(dsn) || (typeof process !== "undefined" ? process.env.NEXT_PUBLIC_ORBIT_KEY : "") || "";
  const endpoint = options.endpoint || (typeof process !== "undefined" ? process.env.NEXT_PUBLIC_ORBIT_ENDPOINT : "");

  currentConfig = {
    ...options,
    dsn,
    apiKey,
    endpoint,
    environment: options.environment || (typeof process !== "undefined" ? process.env.NODE_ENV : "production") || "production",
  };

  setupGlobalHandlers();

  if (typeof window !== "undefined" && process.env.NODE_ENV === "development") {
    console.log("%c[Orbit] Initialized monitoring", "color: #a7ff2f; font-weight: bold;");
  }
}

export const initOrbit = init;

export class OrbitErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    captureException(error);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }
      return React.createElement(
        "div",
        { style: { padding: "2rem", textAlign: "center", color: "#fff", background: "#0a0a0a" } },
        React.createElement("h2", null, "Something went wrong"),
        React.createElement("p", { style: { opacity: 0.6 } }, "This issue has been captured and reported to Orbit Observability."),
        React.createElement(
          "button",
          {
            onClick: () => this.setState({ hasError: false, error: null }),
            style: {
              marginTop: "1rem",
              padding: "0.5rem 1.2rem",
              borderRadius: "9999px",
              background: "#a7ff2f",
              color: "#000",
              fontWeight: "bold",
              border: "none",
              cursor: "pointer",
            },
          },
          "Try Again"
        )
      );
    }
    return this.props.children;
  }
}

export const Orbit = {
  init,
  initOrbit,
  captureException,
  captureMessage,
  captureTrace,
  setUser,
  setTag,
  addBreadcrumb,
  OrbitErrorBoundary,
};

export default Orbit;
