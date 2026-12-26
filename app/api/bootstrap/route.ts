import { assertAdminAccess } from "@/lib/admin-access";
import { NextResponse } from "next/server";

import { COLUMNS, TABLES, officeRequest } from "@/lib/office-store";

export async function GET() {
  const denied = await assertAdminAccess(); if (denied) return denied;
  try {
    const [rows, settings] = await Promise.all([
      officeRequest(`${TABLES.logs}?order=${COLUMNS.eventTime}.desc&limit=1000`),
      officeRequest(`${TABLES.daySettings}?order=weekday.asc`),
    ]);

    return NextResponse.json({
      rows,
      settings,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}
