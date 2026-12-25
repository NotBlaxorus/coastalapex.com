(() => {
  // Set to the HTTPS license service origin (no trailing slash) to enable sales.
  const sandbox = new URLSearchParams(location.search).get("sandbox") === "1" ||
    location.hash.startsWith("#session_id=cs_test_");
  const API = sandbox ? "https://slotinjectionpro-backend.onrender.com/coastal" : "";
  if (sandbox) document.getElementById("availability").textContent =
    "Stripe sandbox preview. Test payments only. No live licenses are issued.";
  for (const form of document.querySelectorAll(".products form")) {
    const message = form.querySelector(".muted");
    const original = message.textContent;
    form.addEventListener("change", () => {
      message.textContent = form.elements.game.value !== "scprp" ? original :
        form.id === "clogs" ? "Adds !cshift to the built-in logs. Review recent activity and repeated combat between players." :
        "Adds !caudit to the built-in whitelist. Review conflicting rules and delegated access.";
    });
  }
  const forms = document.querySelectorAll(".products form");
  const session_id = new URLSearchParams(location.hash.slice(1)).get("session_id");
  const storageKey = "coastal.checkout.nonce";

  async function post(path, data) {
    const response = await fetch(API + path, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data), cache: "no-store", redirect: "error",
      credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(20000)
    });
    if (!response.ok) throw new Error("Request failed");
    return response.json();
  }

  function enableSales(enabled) {
    for (const form of forms) {
      const button = form.querySelector("button");
      button.disabled = !enabled;
      form.querySelector("fieldset").disabled = !enabled;
      button.classList.toggle("btn-primary", enabled);
      button.textContent = enabled ? "Continue to checkout" : "Checkout in progress";
    }
  }

  for (const form of forms) {
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (!API || form.querySelector("button").disabled) return;
      const game = form.elements.game.value;
      enableSales(false);
      const status = form.querySelector('[role="status"]');
      status.textContent = "";
      try {
        const nonce = Array.from(crypto.getRandomValues(new Uint8Array(32)),
          byte => byte.toString(16).padStart(2, "0")).join("");
        sessionStorage.setItem(storageKey, nonce);
        const { url } = await post("/checkout", { product: form.id, game, nonce });
        if (new URL(url).origin !== "https://checkout.stripe.com") throw new Error();
        location.assign(url);
      } catch {
        status.textContent = "Could not open checkout. Allow session storage and try again.";
        enableSales(true);
      }
    });
  }

  if (!session_id) {
    if (API) window.addEventListener("pageshow", () => enableSales(true));
    return;
  }

  const receipt = document.getElementById("receipt");
  const status = document.getElementById("claim-status");
  const retry = document.getElementById("retry");
  const key = document.getElementById("license");
  const reveal = document.getElementById("reveal");
  const copyStatus = document.getElementById("copy-status");
  receipt.hidden = false;
  window.addEventListener("pagehide", () => {
    key.value = "";
    receipt.hidden = true;
  });
  reveal.onclick = () => {
    key.type = key.type === "password" ? "text" : "password";
    reveal.textContent = key.type === "password" ? "Show key" : "Hide key";
  };
  document.getElementById("copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText(key.value);
      copyStatus.textContent = "Key copied. Save it securely before leaving this page.";
    } catch {
      key.focus();
      key.select();
      copyStatus.textContent = "Clipboard unavailable. Show the key and copy it manually.";
    }
  };

  async function claim() {
    retry.hidden = true;
    status.textContent = "Checking payment…";
    try {
      const nonce = sessionStorage.getItem(storageKey);
      if (!nonce || !API) {
        status.textContent = "Return in the tab where you started checkout or contact support with your receipt. Do not pay again.";
        return;
      }
      const { license, product, game } = await post("/claim", { session_id, nonce });
      const form = Array.from(forms).find(item => item.id === product);
      const option = form && Array.from(form.elements.game).find(item => item.value === game);
      if (!option || typeof license !== "string" || !license.trim()) throw new Error();
      history.replaceState(null, "", location.pathname);
      sessionStorage.removeItem(storageKey);
      status.textContent = form.querySelector("h2").textContent + " · " + option.labels[0].textContent;
      key.value = license;
      document.getElementById("key-panel").hidden = false;
      enableSales(true);
    } catch {
      status.textContent = "Your key isn’t ready. Retry in this tab or contact support with your receipt. Do not pay again.";
      retry.hidden = false;
    }
  }
  retry.onclick = claim;
  claim();
})();
