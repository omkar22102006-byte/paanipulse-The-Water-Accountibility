export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="8"
        fill="#0D223A"
        stroke="rgba(34,211,238,0.45)"
        strokeWidth="1.25"
      />
      <path
        d="M16 6.5C16 6.5 9.5 14 9.5 18.6C9.5 22.2 12.4 25 16 25C19.6 25 22.5 22.2 22.5 18.6C22.5 14 16 6.5 16 6.5Z"
        stroke="#22D3EE"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      <path
        d="M11.6 19.2C13.2 17.7 14.7 17.7 16 19.2C17.3 20.7 18.8 20.7 20.4 19.2"
        stroke="#67E8F9"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
