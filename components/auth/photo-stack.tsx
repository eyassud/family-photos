function Print({
  className,
  children,
}: {
  className: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`absolute w-60 bg-stone-50 p-3 pb-10 shadow-xl ${className}`}
    >
      <svg viewBox="0 0 200 200" className="block w-full">
        {children}
      </svg>
    </div>
  );
}

/** Decorative pile of illustrated photo prints. */
export function PhotoStack() {
  return (
    <div className="relative h-[34rem] w-[28rem]">
      <Print className="left-0 top-4 -rotate-6">
        <rect width="200" height="200" fill="#bfe0e8" />
        <circle cx="148" cy="52" r="20" fill="#fbe39b" />
        <path d="M0 140 60 70l45 50 30-32 65 62v50H0z" fill="#5f8f86" />
        <path d="M0 160q55-28 110-6t90-8v54H0z" fill="#2f6657" />
      </Print>
      <Print className="right-0 top-32 rotate-5">
        <rect width="200" height="200" fill="#f6c9a0" />
        <circle cx="100" cy="112" r="34" fill="#ee7f53" />
        <path d="M0 112h200v88H0z" fill="#31677d" />
        <path
          d="M72 128h56M82 144h36M90 160h20"
          stroke="#f6c9a0"
          strokeWidth="5"
          strokeLinecap="round"
        />
      </Print>
      <Print className="bottom-0 left-10 -rotate-2">
        <rect width="200" height="200" fill="#f3dfae" />
        <rect y="156" width="200" height="44" fill="#7c9a5c" />
        <path d="M48 96h104v66H48z" fill="#fbf6ea" />
        <path d="M36 100l64-52 64 52z" fill="#b9503c" />
        <path d="M90 124h22v38H90z" fill="#2f6657" />
        <path d="M60 112h18v18H60zM124 112h18v18h-18z" fill="#8fc0cc" />
      </Print>
    </div>
  );
}
