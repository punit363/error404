import { gsap } from "gsap";
import { readOwnership } from "./ownership.js";

if (document.body.classList.contains("basement-page")) {
  import("./basement.js")
    .then(({ initBasement }) => initBasement())
    .catch((error) => {
      console.error("The basement could not start:", error);
      showWritingFallback();
    });
} else {
  initShop();
}

function showWritingFallback() {
  document.body.classList.add("scene-fallback");
  const paper = document.querySelector("#paper-interface");
  paper.hidden = false;
  document.querySelector("#message").readOnly = false;
  document.querySelector("#desk-caption").hidden = true;
  document.querySelector("#fallback-writing").hidden = false;
}

function initShop() {
  const products = [
    {
      name: "The Novelist",
      color: "#242a25",
      price: 18500,
      description:
        "A dark enamel desktop machine. Round glass-topped keys, a broad carriage, and room for a rather long story.",
    },
    {
      name: "The Weekender",
      color: "#6e7953",
      price: 12800,
      compact: true,
      description:
        "An olive-green portable with an easy manner. A companion for a quiet weekend and a clean sheet of paper.",
    },
    {
      name: "The Unlisted",
      color: "#423b2b",
      rusty: true,
      paper: true,
      price: 666,
      description:
        "No catalogue entry. No service record. There is something written beneath the price.",
    },
    {
      name: "The Editor",
      color: "#643c35",
      price: 16400,
      description:
        "Oxblood lacquer, pale key legends, and a slightly serious disposition. For the sentence that needs another pass.",
    },
    {
      name: "The Letter Writer",
      color: "#c3bca3",
      price: 14200,
      compact: true,
      description:
        "Warm ivory enamel and dark circular keys. Some things still deserve to arrive on paper.",
    },
    {
      name: "The Traveller",
      color: "#667a7b",
      price: 11600,
      compact: true,
      description:
        "A slate-blue portable. A small machine for stories that begin a long way from home.",
    },
  ];
  const currency = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  });
  const ownership = readOwnership();
  if (ownership) {
    const tag = document.querySelector(".smudged-tag");
    tag.textContent = "Claimed";
    tag.classList.add("withdrawn-tag");
    tag.setAttribute(
      "aria-label",
      `Claimed by ${ownership.name}. Revisit the unlisted typewriter`,
    );
    document.querySelector(".haunted-product .product-label p").textContent =
      `Owner: ${ownership.name}`;
    document
      .querySelector(".haunted-link")
      .setAttribute(
        "aria-label",
        "Revisit the unlisted typewriter and its story",
      );
  }
  const dialog = document.querySelector("#product-dialog");
  document.querySelectorAll("[data-open-product]").forEach((button) => {
    button.addEventListener("click", () => {
      const index = Number(button.dataset.openProduct),
        product = products[index];
      document.querySelector("#dialog-title").textContent = product.name;
      document.querySelector("#dialog-description").textContent =
        product.description;
      document.querySelector("#dialog-price").textContent = currency.format(
        product.price,
      );
      const source = button.querySelector("img");
      const image = document.querySelector("#dialog-image");
      image.alt = source.alt;
      if (source.src) image.src = source.src;
      image.hidden = !source.hasAttribute("src");
      dialog.showModal();
    });
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  document.querySelectorAll(".product").forEach((article, i) => {
    const tag = article.querySelector(".price-tag");
    if (!products[i].rusty)
      tag.textContent = currency.format(products[i].price);
  });
  const shopMotion = gsap.matchMedia();
  shopMotion.add("(prefers-reduced-motion: no-preference)", () => {
    const entrance = gsap.timeline({
      defaults: { ease: "power2.out", clearProps: "transform,opacity" },
    });
    entrance
      .from(".shop-header .wordmark", {
        y: 4,
        opacity: 0.75,
        duration: 0.45,
      })
      .from(".shop-intro h1", { y: 10, opacity: 0.8, duration: 0.65 }, 0.04)
      .from(".intro-aside", { y: 6, opacity: 0.8, duration: 0.55 }, 0.12)
      .from(
        ".product-view .machine-image",
        { y: 7, opacity: 0.7, duration: 0.6, stagger: 0.055 },
        0.18,
      );
  });
  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) shopMotion.revert();
  });
  // The public storefront never needs WebGL. This is an opt-in asset authoring mode.
  if (new URLSearchParams(location.search).has("render-catalogue")) {
    import("./catalogue-renderer.js").then(({ renderCatalogue }) =>
      renderCatalogue(products),
    );
  }
}
