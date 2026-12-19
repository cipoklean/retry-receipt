import { getBookingStore } from "@/lib/runtime";

export async function GET() {
  return Response.json({ bookings: getBookingStore().list() });
}

export async function DELETE() {
  getBookingStore().clear();
  return Response.json({ bookings: [] });
}
