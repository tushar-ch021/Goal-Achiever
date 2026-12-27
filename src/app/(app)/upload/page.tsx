import { requirePageUser } from "@/lib/auth";
import { getGeminiConfig } from "@/lib/env";
import { UploadClient } from "@/components/upload/upload-client";

export const dynamic = "force-dynamic";

export default async function UploadPage() {
  await requirePageUser();
  const { maxPdfUploadMb } = getGeminiConfig();
  return <UploadClient maxUploadMb={maxPdfUploadMb} />;
}
