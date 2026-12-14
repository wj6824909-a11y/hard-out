const productList = document.querySelector("#product-list");
const cartCount = document.querySelector("#cart-count");
const productImages = {
  P01: "./assets/mug.jpg",
  P02: "./assets/eco-bag.jpg",
  P03: "./assets/notebook.jpg",
};

function formatPrice(price) {
  return `${new Intl.NumberFormat("ko-KR").format(price)}원`;
}

function createProductCard(product) {
  const card = document.createElement("article");
  card.className = "product-card";

  const art = document.createElement("div");
  art.className = "product-art";
  art.setAttribute("aria-hidden", "true");

  const tag = document.createElement("span");
  tag.className = "product-tag";
  tag.textContent = "WIND PICK";

  const image = document.createElement("img");
  image.className = "product-image";
  image.src = productImages[product.id] ?? "";
  image.alt = "";
  image.loading = "lazy";
  art.append(image, tag);

  const info = document.createElement("div");
  info.className = "product-info";

  const text = document.createElement("div");
  const name = document.createElement("h3");
  name.className = "product-name";
  name.textContent = product.name;

  const price = document.createElement("p");
  price.className = "product-price";
  price.textContent = formatPrice(product.price);
  text.append(name, price);

  const addButton = document.createElement("button");
  addButton.className = "add-button";
  addButton.type = "button";
  addButton.textContent = "+";
  addButton.setAttribute("aria-label", `${product.name} 장바구니에 담기`);
  addButton.addEventListener("click", () => {
    cartCount.textContent = String(Number(cartCount.textContent) + 1);
    addButton.textContent = "✓";
    window.setTimeout(() => {
      addButton.textContent = "+";
    }, 900);
  });

  info.append(text, addButton);
  card.append(art, info);
  return card;
}

async function showProducts() {
  try {
    const response = await fetch("./products.json");
    if (!response.ok) {
      throw new Error(`상품 목록을 불러오지 못했습니다. (${response.status})`);
    }

    const products = await response.json();
    if (!Array.isArray(products)) {
      throw new Error("상품 목록 형식이 올바르지 않습니다.");
    }

    productList.replaceChildren(...products.map(createProductCard));
  } catch (error) {
    console.error("상품 목록을 불러오는 중 오류가 발생했습니다.", error);
    const message = document.createElement("p");
    message.className = "error-message";
    message.textContent =
      "상품을 불러오지 못했어요. 페이지를 로컬 웹 서버에서 열고 다시 시도해 주세요.";
    productList.replaceChildren(message);
  }
}

showProducts();
