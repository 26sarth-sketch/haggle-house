// The painting of the shop front. The awning is tinted by the style the player picked.
const AWNING = "29.4% 27.3%, 100% 11.8%, 100% 15.4%, 83% 28%, 82.8% 35%, 76% 35.8%, 70% 36.4%, 63% 37.6%, 57% 38.4%, 50% 39%, 43% 40%, 36% 40.9%, 30% 41.2%, 24% 42%, 19% 42.8%, 13.2% 43.4%, 13% 39.2%";
export function ShopPainting({ awning, fill }: { awning: string; fill?: boolean }) {
  return (
    <div className={fill ? "shop-painting" : "relative w-full aspect-[768/1376]"}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/scenes/shop-front.jpg" alt="" className="absolute inset-0 w-full h-full" />
      {awning !== "red" && <div className="absolute inset-0 mix-blend-hue" style={{ background: awning, clipPath: `polygon(${AWNING})` }} />}
    </div>
  );
}

// A small crop of it, for choosing an awning.
export function ShopFront({ awning }: { awning: string }) {
  return <div className="relative h-[110px] overflow-hidden"><div className="absolute inset-x-0 -top-[58%] -mt-2"><ShopPainting awning={awning} /></div></div>;
}
