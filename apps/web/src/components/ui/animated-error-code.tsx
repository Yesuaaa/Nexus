export function AnimatedErrorCode({ code }: { code: 404 | 500 | 503 }) {
  return (
    <p className="text-[5rem] leading-none font-extrabold text-[color:var(--portal-selected-text,#294a9b)]">
      <span className="sr-only">{code}.</span>
      <span
        aria-hidden="true"
        className="inline-flex [&>span:nth-child(2)]:[animation-delay:120ms] [&>span:nth-child(3)]:[animation-delay:240ms] motion-safe:[&>span]:animate-error-code-bounce"
      >
        {Array.from(String(code), (digit, index) => (
          <span key={index}>{digit}</span>
        ))}
      </span>
    </p>
  )
}
