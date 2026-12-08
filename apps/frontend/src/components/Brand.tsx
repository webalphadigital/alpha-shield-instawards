import Image from "next/image";

export function Brand({ size = 32, tagline = false }: { size?: number; tagline?: boolean }) {
  return <span className="flex items-center gap-2.5">
    <Image src="/mark.png" alt="" width={size} height={size} priority />
    <span className="leading-tight">
      <span className="block whitespace-nowrap text-lg font-extrabold tracking-tight text-slate-100">Alpha <span className="text-violet-500">Shield</span></span>
      {tagline && <span className="brand-tag block text-[10px] font-semibold uppercase tracking-[.22em] text-slate-500">Web3 transaction security</span>}
    </span>
  </span>;
}
