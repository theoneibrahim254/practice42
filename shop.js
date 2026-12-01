const products = [
  { id: "headphones", name: "Good Mood Headphones", category: "electronics", price: 3900, oldPrice: 5500, tag: "A little bestseller", color: "lavender", image: "photo-1505740420928-5e560c06d30e", description: "Comfy ear cushions, easy listening and all your favourite sounds.", featured: true },
  { id: "speaker", name: "Pocket-Sized Speaker", category: "electronics", price: 2800, tag: "Music to go", color: "sage", image: "photo-1608043152269-423dbba4e7e1", description: "Take your playlists along for the ride.", featured: true },
  { id: "desk-lamp", name: "Little Glow Desk Lamp", category: "electronics", price: 3400, tag: "A bright idea", color: "peach", image: "photo-1507473885765-e6ed057f782c", description: "A soft, cosy glow for your favourite reading nook.", featured: false },
  { id: "earbuds", name: "Everyday Earbuds", category: "electronics", price: 2400, oldPrice: 3200, tag: "Easy listening", color: "blue", image: "photo-1590658268037-6bf12165a8df", description: "Pocket-sized, fuss-free sound for everyday adventures.", featured: true },
  { id: "cutting-board", name: "Sunday Chopping Board", category: "kitchen", price: 2200, tag: "The kitchen classic", color: "peach", image: "photo-1547592180-85f173990554", description: "Your trusty sidekick for chopping, sharing and snacking.", featured: true },
  { id: "ceramic-mugs", name: "Slow Morning Mug Set", category: "kitchen", price: 2600, tag: "Two cups of happy", color: "lavender", image: "photo-1514228742587-6b1558fcca3d", description: "Two favourite mugs for those lovely, lingering mornings.", featured: false },
  { id: "kitchen-tools", name: "Little Kitchen Helpers", category: "kitchen", price: 1800, tag: "A handy handful", color: "sage", image: "photo-1556911220-e15b29be8c8f", description: "The handy everyday utensils that earn their drawer space.", featured: false },
  { id: "linen-apron", name: "Everyday Linen Apron", category: "kitchen", price: 3200, oldPrice: 4000, tag: "Ready when you are", color: "blue", image: "photo-1600566753086-00f18fb6b3ea", description: "A comfy, easy-to-wash apron for real-life cooking.", featured: false },
  { id: "classic-watch", name: "The Anywhere Watch", category: "watches", price: 4200, oldPrice: 5800, tag: "Easy on the eyes", color: "blue", image: "photo-1523275335684-37898b6baf30", description: "A simple little timepiece that goes with everything.", featured: true },
  { id: "gold-watch", name: "Golden Hour Watch", category: "watches", price: 4800, tag: "A lovely little gift", color: "peach", image: "photo-1524592094714-0f0654e20314", description: "A soft golden finish that adds a little sunshine.", featured: false },
  { id: "silver-watch", name: "Everyday Silver Watch", category: "watches", price: 4500, tag: "Just your style", color: "lavender", image: "photo-1434056886845-dac89ffe9b56", description: "An easy-to-wear, classic look for any day of the week.", featured: false },
  { id: "watch-case", name: "Little Watch Travel Case", category: "watches", price: 1900, tag: "Take it along", color: "sage", image: "photo-1524805444758-089113d48a6d", description: "A soft, tidy home for your favourite watch, on the go.", featured: false }
];

const money = (amount) => `KSh ${new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 }).format(amount)}`;
const imageUrl = (image, width = 700) => `https://images.unsplash.com/${image}?auto=format&fit=crop&w=${width}&q=80`;
const categoryNames = { electronics: "Electronics", kitchen: "Kitchen", watches: "Watches" };

function cardMarkup(product) {
  const badge = product.oldPrice ? `<span class="product-badge badge-sale">A little less</span>` : `<span class="product-badge">${product.tag}</span>`;
  return `<article class="product-card">
    <div class="product-image image-${product.color}">
      <a class="product-image-link" href="${categoryNames[product.category].toLowerCase()}.html" aria-label="Explore ${categoryNames[product.category].toLowerCase()}">
        <img src="${imageUrl(product.image)}" alt="${product.name}" loading="lazy">
      </a>
      ${badge}<button class="quick-add" type="button" data-add="${product.id}" aria-label="Add ${product.name} to your bag">+</button>
    </div>
    <div class="product-info"><span class="product-category">${categoryNames[product.category]}</span><h3>${product.name}</h3>
      <p class="product-description">${product.description}</p><div class="product-price"><strong>${money(product.price)}</strong>${product.oldPrice ? `<del>${money(product.oldPrice)}</del>` : ""}<button class="add-button" type="button" data-add="${product.id}">Add to bag <span aria-hidden="true">+</span></button></div>
    </div>
  </article>`;
}

function renderCatalog() {
  document.querySelectorAll("[data-product-grid]").forEach((grid) => {
    const type = grid.dataset.productGrid;
    let selection = products;
    if (type === "featured") selection = products.filter((item) => item.featured);
    if (categoryNames[type]) selection = products.filter((item) => item.category === type);
    if (type === "deals") selection = products.filter((item) => item.price < 5000);
    if (type === "search") {
      const query = new URLSearchParams(location.search).get("q")?.trim() || "";
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      selection = words.length
        ? products.filter((item) => words.every((word) => `${item.name} ${item.category} ${item.description} ${item.tag}`.toLowerCase().includes(word)))
        : [];
      const summary = document.querySelector(".search-summary");
      if (summary) summary.textContent = query ? `${selection.length} ${selection.length === 1 ? "good find" : "good finds"} for “${query}”` : "Type in the search bar above to find something lovely.";
      const noResults = document.querySelector(".no-results");
      if (noResults) noResults.hidden = selection.length > 0;
    }
    grid.innerHTML = selection.map(cardMarkup).join("");
    const count = document.querySelector(`[data-count-for="${type}"]`);
    if (count) count.textContent = `${selection.length} thoughtful finds`;
  });
}

function readCart() {
  try {
    const stored = JSON.parse(localStorage.getItem("everyday-cart") || "[]");
    if (!Array.isArray(stored)) throw new TypeError("Saved shopping bag is not a list.");
    return stored.filter((item) =>
      item && products.some((product) => product.id === item.id) &&
      Number.isInteger(item.quantity) && item.quantity > 0
    );
  } catch (error) {
    console.error("Could not read the saved shopping bag.", error);
    return [];
  }
}

let cart = readCart();

function saveCart() {
  try {
    localStorage.setItem("everyday-cart", JSON.stringify(cart));
  } catch (error) {
    console.error("Could not save your shopping bag.", error);
    showToast("Your bag couldn’t be saved on this device. Please check your browser storage settings.");
  }
}

function renderCart() {
  const count = cart.reduce((total, item) => total + item.quantity, 0);
  const subtotal = cart.reduce((total, item) => total + products.find((product) => product.id === item.id).price * item.quantity, 0);
  document.querySelectorAll(".cart-count").forEach((el) => { el.textContent = count; });
  document.querySelectorAll(".cart-heading-count").forEach((el) => { el.textContent = `(${count})`; });
  document.querySelectorAll(".cart-subtotal").forEach((el) => { el.textContent = money(subtotal); });
  document.querySelectorAll(".cart-empty").forEach((el) => { el.hidden = cart.length > 0; });
  document.querySelectorAll(".cart-footer").forEach((el) => { el.hidden = cart.length === 0; });
  document.querySelectorAll(".cart-items").forEach((container) => {
    container.innerHTML = cart.map((item) => {
      const product = products.find((entry) => entry.id === item.id);
      return `<article class="cart-item"><img src="${imageUrl(product.image, 180)}" alt=""><div><h3>${product.name}</h3><strong>${money(product.price)}</strong><div class="quantity-control"><button type="button" data-quantity="${product.id}" data-change="-1" aria-label="Remove one ${product.name}">−</button><span>${item.quantity}</span><button type="button" data-quantity="${product.id}" data-change="1" aria-label="Add one ${product.name}">+</button></div></div><button class="remove-item" type="button" data-remove="${product.id}" aria-label="Remove ${product.name} from your bag">×</button></article>`;
    }).join("");
  });
}

function getCheckoutDialog() {
  let dialog = document.querySelector(".checkout-dialog");
  if (dialog) return dialog;

  dialog = document.createElement("dialog");
  dialog.className = "checkout-dialog";
  dialog.setAttribute("aria-labelledby", "checkout-title");
  dialog.innerHTML = `
    <button class="checkout-close" type="button" aria-label="Close M-Pesa checkout">×</button>
    <span class="eyebrow"><span class="eyebrow-dot"></span>SAFE, SIMPLE M-PESA CHECKOUT</span>
    <h2 id="checkout-title">Pay with M-Pesa.</h2>
    <p class="checkout-intro">We’ll prompt the phone you enter and send payment to the store’s registered PayBill or Till. Check the amount before paying; never share your M-Pesa PIN.</p>
    <div class="checkout-summary"><span>Your total</span><strong class="checkout-total"></strong></div>
    <form class="checkout-form">
      <label for="checkout-phone">Your M-Pesa phone number</label>
      <input id="checkout-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="13" pattern="(?:\\+?254|0)(?:7|1)[0-9]{8}" placeholder="0712 345 678" aria-describedby="checkout-phone-hint" required>
      <small id="checkout-phone-hint">Use the M-Pesa number for this payment, e.g. 0712 345 678 or +254712345678.</small>
      <p class="checkout-status" role="status" aria-live="polite"></p>
      <button class="button button-dark checkout-submit" type="submit">Send payment prompt <span aria-hidden="true">→</span></button>
      <small class="checkout-test-note" hidden>Safaricom sandbox: test payments only. No real money is charged.</small>
    </form>`;
  document.body.append(dialog);
  dialog.querySelector(".checkout-close").addEventListener("click", () => dialog.close());
  dialog.querySelector("#checkout-phone").addEventListener("input", (event) => {
    event.currentTarget.setCustomValidity("");
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.querySelector(".checkout-form").addEventListener("submit", startMpesaPayment);
  return dialog;
}

function openCheckout() {
  if (!cart.length) {
    showToast("Add a good find to your bag before checkout.");
    return;
  }
  const dialog = getCheckoutDialog();
  const total = cart.reduce((sum, item) => {
    const product = products.find((entry) => entry.id === item.id);
    return sum + product.price * item.quantity;
  }, 0);
  dialog.querySelector(".checkout-total").textContent = money(total);
  dialog.querySelector(".checkout-status").textContent = "";
  dialog.querySelector(".checkout-submit").disabled = false;
  dialog.querySelector(".checkout-submit").type = "submit";
  dialog.querySelector(".checkout-submit").innerHTML = 'Send payment prompt <span aria-hidden="true">→</span>';
  dialog.querySelector("#checkout-phone").value = "";
  dialog.querySelector(".checkout-test-note").hidden = true;
  dialog.showModal();
  dialog.querySelector("#checkout-phone").focus();
}

function normalizeKenyanPhone(value) {
  const compact = value.trim().replace(/[\s()-]/g, "");
  if (/^0[17]\d{8}$/.test(compact)) return `254${compact.slice(1)}`;
  if (/^\+?254[17]\d{8}$/.test(compact)) return compact.replace(/^\+/, "");
  return null;
}

function delay(milliseconds) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

async function startMpesaPayment(event) {
  event.preventDefault();
  const dialog = event.currentTarget.closest("dialog");
  const status = dialog.querySelector(".checkout-status");
  const submit = dialog.querySelector(".checkout-submit");
  if (window.location.protocol === "file:") {
    status.textContent = "M-Pesa checkout cannot run when the site is opened from a file. Open it through a web server at an http:// or https:// address.";
    submit.disabled = false;
    return;
  }
  const phone = normalizeKenyanPhone(dialog.querySelector("#checkout-phone").value);
  if (!phone) {
    dialog.querySelector("#checkout-phone").setCustomValidity("Enter a valid Kenyan mobile number, such as 0712 345 678.");
    dialog.querySelector("#checkout-phone").reportValidity();
    return;
  }
  dialog.querySelector("#checkout-phone").setCustomValidity("");

  const items = cart.map(({ id, quantity }) => ({ id, quantity }));
  let promptSent = false;
  submit.disabled = true;
  status.textContent = "Connecting securely to M-Pesa…";

  try {
    const response = await fetch("/api/mpesa/stkpush", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, items })
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(payload?.error || "M-Pesa checkout is unavailable. Please try again later.");
    }

    promptSent = true;
    if (payload.testMode === true) {
      dialog.querySelector(".checkout-test-note").hidden = false;
    }
    status.textContent = `An M-Pesa prompt is being sent to ${phone.replace(/^254/, "+254")}. Approve it on your phone. Never share your PIN.`;

    for (let attempt = 0; attempt < 9; attempt += 1) {
      await delay(8000);
      const checkResponse = await fetch("/api/mpesa/status", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderToken: payload.orderToken })
      });
      const result = await checkResponse.json().catch(() => null);
      if (!checkResponse.ok) {
        throw new Error(result?.error || "Could not check the M-Pesa payment.");
      }

      if (result.status === "paid") {
        for (const purchased of items) {
          const current = cart.find((item) => item.id === purchased.id);
          if (current) current.quantity -= purchased.quantity;
        }
        cart = cart.filter((item) => item.quantity > 0);
        saveCart();
        renderCart();
        status.textContent = "Payment confirmed. Thank you for shopping with Everyday!";
        submit.textContent = "Payment confirmed";
        submit.disabled = false;
        submit.type = "button";
        submit.addEventListener("click", () => dialog.close(), { once: true });
        return;
      }
      if (result.status === "failed") {
        promptSent = false;
        throw new Error("The payment was declined or cancelled. You can try again when you’re ready.");
      }
      status.textContent = "Waiting for you to approve the M-Pesa prompt. Keep your phone nearby; never share your PIN.";
    }

    status.textContent = "Payment confirmation is taking longer than expected. Please check your M-Pesa messages before retrying.";
  } catch (error) {
    status.textContent = error.message;
    if (promptSent) {
      status.textContent = `${error.message} Your payment prompt may still be active. Check your M-Pesa messages before attempting another payment.`;
      submit.disabled = true;
      submit.textContent = "Payment prompt sent";
    } else {
      submit.disabled = false;
    }
  }
}

function showToast(message) {
  const region = document.querySelector(".toast-region");
  if (!region) return;
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  region.replaceChildren(toast);
  window.setTimeout(() => toast.remove(), 3000);
}

function setCartOpen(open) {
  const drawer = document.querySelector(".cart-drawer");
  const backdrop = document.querySelector(".cart-backdrop");
  drawer.classList.toggle("is-open", open);
  drawer.setAttribute("aria-hidden", String(!open));
  backdrop.hidden = !open;
  document.body.classList.toggle("cart-open", open);
  if (open) drawer.querySelector(".cart-close").focus();
}

renderCatalog();
renderCart();

document.addEventListener("click", (event) => {
  const addButton = event.target.closest("[data-add]");
  if (addButton) {
    const product = products.find((item) => item.id === addButton.dataset.add);
    const existing = cart.find((item) => item.id === product.id);
    if (existing) existing.quantity += 1;
    else cart.push({ id: product.id, quantity: 1 });
    saveCart();
    renderCart();
    showToast(`${product.name} added to your bag.`);
    return;
  }

  const quantityButton = event.target.closest("[data-quantity]");
  if (quantityButton) {
    const item = cart.find((entry) => entry.id === quantityButton.dataset.quantity);
    item.quantity += Number(quantityButton.dataset.change);
    if (item.quantity <= 0) cart = cart.filter((entry) => entry !== item);
    saveCart();
    renderCart();
    return;
  }

  const removeButton = event.target.closest("[data-remove]");
  if (removeButton) {
    cart = cart.filter((item) => item.id !== removeButton.dataset.remove);
    saveCart();
    renderCart();
    return;
  }

  if (event.target.closest(".cart-trigger")) setCartOpen(true);
  if (event.target.closest(".cart-close, .cart-continue, .cart-backdrop")) setCartOpen(false);

  const menuButton = event.target.closest(".menu-trigger");
  if (menuButton) {
    const nav = document.querySelector(".main-nav");
    const expanded = menuButton.getAttribute("aria-expanded") === "true";
    menuButton.setAttribute("aria-expanded", String(!expanded));
    menuButton.setAttribute("aria-label", expanded ? "Open navigation" : "Close navigation");
    nav.classList.toggle("is-open", !expanded);
  }

  if (event.target.closest(".checkout-button")) openCheckout();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && document.body.classList.contains("cart-open")) setCartOpen(false);
});

document.querySelectorAll(".newsletter-form, .contact-form").forEach((form) => {
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    if (form.classList.contains("newsletter-form")) {
      showToast("You’re on the list. Watch your inbox for a little good news!");
    } else {
      showToast("Thanks for your note! Our everyday team will be in touch.");
    }
    form.reset();
  });
});
