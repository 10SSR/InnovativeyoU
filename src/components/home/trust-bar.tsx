export function TrustBar() {
  return (
    <ul
      className="iyu-trust iyu-glass"
      style={{ marginLeft: 0, marginRight: 0, paddingLeft: 28, listStyle: "none" }}
      aria-label="What you get"
    >
      <li className="iyu-trust__item" data-testid="trust-item-1">
        <svg aria-hidden="true">
          <use href="#i-cube" />
        </svg>
        <span>
          <strong>Editable kits</strong>Change any part in your cart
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
          <strong>Prices include GST</strong>Invoice with every order
        </span>
      </li>
    </ul>
  );
}
