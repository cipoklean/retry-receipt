import { getBookingStore } from "@/lib/runtime";
import { conversationIdSchema } from "@/lib/intent";

function parseConversationId(request: Request): string | null {
  const raw = new URL(request.url).searchParams.get("conversationId");
  if (!raw) return null;
  const parsed = conversationIdSchema.safeParse(raw);
  return parsed.success ? raw : null;
}

export async function GET(request: Request) {
  const conversationId = parseConversationId(request);
  if (!conversationId) {
    return Response.json(
      { error: "Enter a valid conversation ID." },
      { status: 400 },
    );
  }
  return Response.json({ bookings: getBookingStore().list(conversationId) });
}

export async function DELETE(request: Request) {
  const conversationId = parseConversationId(request);
  if (!conversationId) {
    return Response.json(
      { error: "Enter a valid conversation ID." },
      { status: 400 },
    );
  }
  getBookingStore().clear(conversationId);
  return Response.json({ bookings: [] });
}
