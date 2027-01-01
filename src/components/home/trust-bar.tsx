export function TrustBar({ shopLive = false }: { shopLive?: boolean }) {
  return (
    <div className="iyu-trust" aria-label="What you get">
      <div className="iyu-trust__head">
        <strong className="iyu-trust__title">Why InnovativeyoU?</strong>
        <span className="iyu-trust__sub">
          More than just a store — a complete engineering ecosystem.
        </span>
      </div>
      <ul
        className="iyu-trust__list"
        style={{ margin: 0, padding: 0, listStyle: "none" }}
      >
        <li className="iyu-trust__item" data-testid="trust-item-1">
          <svg aria-hidden="true">
            <use href="#i-cube" />
          </svg>
          <span>
            <strong>Editable kits</strong>
            {shopLive ? "Change any part in your cart" : "Swap parts in your list"}
          </span>
        </li>
        <li className="iyu-trust__item" data-testid="trust-item-2">
          <svg aria-hidden="true">
            <use href="#i-shield" />
          </svg>
          <span>
            <strong>Fit checks</strong>From set compatibility rules
          </span>
        </li>
        <li className="iyu-trust__item" data-testid="trust-item-3">
          <svg aria-hidden="true">
            <use href="#i-search" />
          </svg>
          <span>
            <strong>Typo-friendly search</strong>Kits first, then parts
          </span>
        </li>
        <li className="iyu-trust__item" data-testid="trust-item-4">
          <svg aria-hidden="true">
            <use href="#i-receipt" />
          </svg>
          <span>
            <strong>{shopLive ? "Prices include GST" : "GST-ready billing"}</strong>
            {shopLive ? "Invoice with every order" : "INR invoices when shop opens"}
          </span>
        </li>
      </ul>
    </div>
  );
}
