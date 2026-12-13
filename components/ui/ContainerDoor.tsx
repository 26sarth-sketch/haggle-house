// The closed door of each container, painted. Used big on the stage and small in the header.
import { CONTAINERS, type ContainerKey } from "@/lib/game/containers";
export default function ContainerDoor({ type }: { type: ContainerKey }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={CONTAINERS[type].door} alt="" draggable={false} className="w-full h-full object-cover select-none" />;
}
