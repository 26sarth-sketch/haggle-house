// Behind the counter of your shop. The painted counter's top edge sits 22cqw above the bottom, so
// anything placed there (a customer, an item) stands exactly on it. The parent needs [container-type:inline-size].
import type { ReactNode } from "react";
const LIGHT = ["transparent", "transparent", "rgba(214,92,30,0.18)", "rgba(88,40,90,0.3)", "rgba(20,24,70,0.4)"];
export default function ShopInterior({ wall, time, children }: { wall?: string; time: number; children?: ReactNode }) {
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden bg-stone-950">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/scenes/shop-interior.jpg" alt="" className="absolute inset-x-0 w-full max-w-none" style={{ bottom: "-18.7cqw" }} />
      {wall && <div className="absolute inset-x-0 top-0 mix-blend-soft-light opacity-50" style={{ background: wall, bottom: "22cqw" }} />}
      <div className="absolute inset-0 mix-blend-multiply" style={{ background: LIGHT[Math.max(0, Math.min(4, time))] }} />
      <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(15,9,6,0.55), transparent 45%)" }} />
      {children}
    </div>
  );
}
