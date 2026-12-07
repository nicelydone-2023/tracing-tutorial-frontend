import { useState } from "react";
import * as Sentry from "@sentry/react";
import "./App.css";

const BACKEND_URL =
  import.meta.env.VITE_BACKEND_URL ?? "http://localhost:3001";

function App() {
  const [data, setData] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [statusMessage, setStatusMessage] = useState(null);
  const [loadingAction, setLoadingAction] = useState(null);

  async function getProduct(slug) {
    setData(null);
    const url = `${BACKEND_URL}/products/${slug}/`;
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Response status: ${response.status}`);
      }

      const json = await response.json();
      setData(json);
    } catch (error) {
      console.error(error.message);
      Sentry.captureException(error);
      throw error;
    }
    if (!modalOpen) toggleModal();
  }

  async function handleCheckoutFailure() {
    setLoadingAction("checkout");
    setStatusMessage(null);
    if (Sentry.metrics?.count) {
      Sentry.metrics.count("orders.checkout.attempt", 1, {
        attributes: { order_ref: "ND-1001", source: "storefront" },
      });
    }
    Sentry.logger.info("Starting storefront checkout", { orderRef: "ND-1001" });

    try {
      const response = await fetch(`${BACKEND_URL}/api/orders/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderRef: "ND-1001", product: "Kitten Mittens" }),
      });
      const json = await response.json();
      if (!response.ok) {
        const err = new Error(json.error || `Checkout HTTP ${response.status} for ND-1001`);
        Sentry.logger.error("Storefront checkout failed", {
          orderRef: "ND-1001",
          status: response.status,
        });
        Sentry.withScope((scope) => {
          scope.setTag("order.ref", "ND-1001");
          scope.setTag("checkout.flow", "storefront");
          Sentry.captureException(err);
        });
        setStatusMessage({ type: "error", text: err.message });
        return;
      }
      setStatusMessage({ type: "success", text: "Checkout succeeded." });
    } catch (error) {
      Sentry.captureException(error);
      setStatusMessage({ type: "error", text: error.message });
    } finally {
      setLoadingAction(null);
    }
  }

  async function handleValidateOrder() {
    setLoadingAction("validate");
    setStatusMessage(null);
    try {
      const response = await fetch(`${BACKEND_URL}/api/orders/validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderRef: "ND-1002",
          quantity: Number(quantity),
          product: "Doggles",
        }),
      });
      const json = await response.json();
      if (!response.ok) {
        Sentry.logger.warn("Frontend received validation warning", {
          orderRef: "ND-1002",
          quantity: Number(quantity),
        });
        setStatusMessage({ type: "warning", text: json.error });
        return;
      }
      setStatusMessage({ type: "success", text: json.message });
    } catch (error) {
      Sentry.captureException(error);
      setStatusMessage({ type: "error", text: error.message });
    } finally {
      setLoadingAction(null);
    }
  }

  async function handleSlowLookup() {
    setLoadingAction("lookup");
    setStatusMessage(null);
    const start = performance.now();
    try {
      const response = await fetch(`${BACKEND_URL}/api/orders/lookup?ref=ND-1003`);
      const json = await response.json();
      const durationMs = Math.round(performance.now() - start);
      if (Sentry.metrics?.distribution) {
        Sentry.metrics.distribution("orders.lookup.duration", durationMs, {
          unit: "millisecond",
          attributes: { order_ref: "ND-1003", source: "storefront" },
        });
      }
      Sentry.logger.info("Frontend order lookup completed", {
        orderRef: "ND-1003",
        durationMs,
      });
      setStatusMessage({
        type: "info",
        text: `Order ${json.orderRef} (${json.status}) loaded in ${json.durationMs}ms.`,
      });
    } catch (error) {
      Sentry.captureException(error);
      setStatusMessage({ type: "error", text: error.message });
    } finally {
      setLoadingAction(null);
    }
  }

  async function handleInventoryLockAlert() {
    setLoadingAction("alert");
    setStatusMessage(null);
    try {
      const response = await fetch(`${BACKEND_URL}/api/orders/inventory-lock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderRef: "ND-2001" }),
      });
      const json = await response.json();
      const err = new Error(json.error || "Checkout inventory lock failed for ND-2001");
      Sentry.captureException(err);
      setStatusMessage({ type: "error", text: err.message });
    } catch (error) {
      Sentry.captureException(error);
      setStatusMessage({ type: "error", text: error.message });
    } finally {
      setLoadingAction(null);
    }
  }

  function toggleModal() {
    const modalDiv = document.querySelector(".modal");
    if (modalDiv.classList.contains("hidden")) {
      modalDiv.classList.remove("hidden");
      setModalOpen(true);
    } else {
      modalDiv.classList.add("hidden");
      setModalOpen(false);
    }
  }

  return (
    <div className="app">
      <header className="navbar">
        <div className="navbar-inner">
          <span className="brand">🛍️ Nicelydone Storefront</span>
          <nav className="nav-links">
            <a href="#products">Products</a>
            <a href="#checkout-tools">Checkout</a>
          </nav>
        </div>
      </header>

      <main>
        <section className="hero">
          <h1>Everything you need. Nothing you don't.</h1>
          <p className="hero-tagline">
            "If we don't have it, you don't need it."
          </p>
        </section>

        <section
          id="checkout-tools"
          style={{
            maxWidth: "960px",
            margin: "0 auto 2rem",
            padding: "1.5rem",
            background: "#fff",
            borderRadius: "12px",
            border: "1px solid #e2e8f0",
            boxShadow: "0 2px 6px rgba(0,0,0,0.04)",
          }}
        >
          <h2 style={{ marginTop: 0, fontSize: "1.25rem" }}>
            Order & Checkout Actions
          </h2>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "0.75rem",
              alignItems: "center",
            }}
          >
            <button
              className="btn"
              onClick={handleCheckoutFailure}
              disabled={loadingAction !== null}
            >
              {loadingAction === "checkout"
                ? "Processing..."
                : "Checkout Order (ND-1001)"}
            </button>

            <label style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
              Qty:
              <input
                type="number"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                style={{ width: "60px", padding: "0.4rem" }}
              />
            </label>

            <button
              className="btn"
              onClick={handleValidateOrder}
              disabled={loadingAction !== null}
            >
              Validate Quantity (ND-1002)
            </button>

            <button
              className="btn"
              onClick={handleSlowLookup}
              disabled={loadingAction !== null}
            >
              {loadingAction === "lookup"
                ? "Looking up..."
                : "Slow Order Lookup (ND-1003)"}
            </button>

            <button
              className="btn"
              onClick={handleInventoryLockAlert}
              disabled={loadingAction !== null}
              style={{ background: "#475569" }}
            >
              Trigger Inventory Lock (ND-2001)
            </button>
          </div>

          {statusMessage && (
            <div
              role="status"
              style={{
                marginTop: "1rem",
                padding: "0.75rem 1rem",
                borderRadius: "8px",
                background:
                  statusMessage.type === "error"
                    ? "#fee2e2"
                    : statusMessage.type === "warning"
                      ? "#fef3c7"
                      : "#dcfce7",
                color:
                  statusMessage.type === "error"
                    ? "#991b1b"
                    : statusMessage.type === "warning"
                      ? "#92400e"
                      : "#166534",
              }}
            >
              {statusMessage.text}
            </div>
          )}
        </section>

        <section id="products" className="products">
          <h2 className="section-title">Featured Products</h2>
          <div className="product-grid">
            <article className="product-card">
              <div className="product-thumb">🧤</div>
              <h3 className="product-name">Kitten Mittens</h3>
              <button
                className="btn"
                onClick={() => getProduct("kitten-mittens")}
              >
                View details
              </button>
            </article>
            <article className="product-card">
              <div className="product-thumb">🕶️</div>
              <h3 className="product-name">Doggles</h3>
              <button className="btn" onClick={() => getProduct("doggles")}>
                View details
              </button>
            </article>
            <article className="product-card">
              <div className="product-thumb">🤡</div>
              <h3 className="product-name">Clown Shoes</h3>
              <button className="btn" onClick={() => getProduct("clown-shoes")}>
                View details
              </button>
            </article>
            <article className="product-card">
              <div className="product-thumb">💧</div>
              <h3 className="product-name">Nonfat Water</h3>
              <button className="btn" onClick={() => getProduct("nonfat-water")}>
                View details
              </button>
            </article>
          </div>
        </section>
      </main>

      <div className="modal hidden">
        <div className="modal-content">
          <button
            className="modal-exit"
            onClick={toggleModal}
            aria-label="Close"
          >
            ×
          </button>
          {data ? (
            <>
              <img
                className="modal-img"
                src={`${BACKEND_URL}/${data.imgPath}`}
                alt={data.title}
              />
              <h2>{data.title}</h2>
              <p className="modal-description">{data.description}</p>
            </>
          ) : (
            <p>Something went wrong.</p>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
