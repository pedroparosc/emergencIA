import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { simulatorEnabled } from "@/lib/config";
import { Simulator } from "./Simulator";

// Lê ENABLE_SIMULATOR a cada requisição (e não só no build).
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Simulador",
  description: "Teste a conversa do emergencIA no navegador, sem precisar do WhatsApp.",
};

export default function SimulatorPage() {
  if (!simulatorEnabled()) notFound();
  return <Simulator />;
}
