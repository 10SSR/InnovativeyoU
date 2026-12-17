import {
  Activity,
  BatteryCharging,
  Bot,
  CircuitBoard,
  Cog,
  Cpu,
  Package,
  Radio,
  Wind,
  Wrench,
} from "lucide-react";

export function CategoryIcon({
  categoryId,
  className = "h-12 w-12 text-muted/60",
}: {
  categoryId?: string | null;
  className?: string;
}) {
  switch (categoryId) {
    case "microcontrollers":
      return <Cpu className={className} />;
    case "sensors":
      return <Activity className={className} />;
    case "motors":
    case "motor-drivers":
    case "motors-drivers":
      return <Cog className={className} />;
    case "drone-parts":
      return <Wind className={className} />;
    case "batteries-power":
      return <BatteryCharging className={className} />;
    case "communication":
      return <Radio className={className} />;
    case "electronics-basics":
    case "pcb-prototyping":
    case "wires-connectors":
      return <CircuitBoard className={className} />;
    case "robotics-mechanical":
      return <Bot className={className} />;
    case "kits-sets":
      return <Package className={className} />;
    case "tools-soldering":
      return <Wrench className={className} />;
    default:
      return <Cpu className={className} />;
  }
}
