import { Suspense } from "react";
import { permanentRedirect } from "next/navigation";

async function AssistantRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(sp)) {
    if (typeof value === "string") {
      params.set(key, value);
    } else if (Array.isArray(value)) {
      for (const v of value) params.append(key, v);
    }
  }
  const qs = params.toString();
  permanentRedirect(qs ? `/ai?${qs}` : "/ai");
  return null;
}

export default function AssistantRedirectPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={null}>
      <AssistantRedirect searchParams={props.searchParams} />
    </Suspense>
  );
}
