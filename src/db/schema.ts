import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

export const areas = pgTable("areas", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  deliveryOrder: integer("delivery_order").notNull().default(0),
  routeDay: text("route_day").notNull().default(""),
});

export const customers = pgTable(
  "customers",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    phone: text("phone").notNull().unique(),
    type: text("type").notNull().default("family"),
    institutionName: text("institution_name").notNull().default(""),
    contactPerson: text("contact_person").notNull().default(""),
    areaId: integer("area_id").references(() => areas.id, { onDelete: "set null" }),
    address: text("address").notNull().default(""),
    landmark: text("landmark").notNull().default(""),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    floor: integer("floor").notNull().default(1),
    hasLift: boolean("has_lift").notNull().default(false),
    weeklyJars: integer("weekly_jars").notNull().default(0),
    pricePerJar: integer("price_per_jar"),
    surveyPrice: text("survey_price"),
    currentSource: text("current_source"),
    deliveryPref: text("delivery_pref"),
    paymentMethod: text("payment_method").notNull().default("cash"),
    status: text("status").notNull().default("lead"),
    consentAt: timestamp("consent_at", { withTimezone: true }),
    promoConsent: boolean("promo_consent").notNull().default(false),
    notes: text("notes").notNull().default(""),
    source: text("source").notNull().default("web"),
    deletionRequestedAt: timestamp("deletion_requested_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("customers_area_idx").on(t.areaId)],
);

export const subscriptions = pgTable("subscriptions", {
  id: serial("id").primaryKey(),
  customerId: integer("customer_id")
    .notNull()
    .references(() => customers.id, { onDelete: "cascade" }),
  jars: integer("jars").notNull().default(1),
  frequency: text("frequency").notNull().default("weekly"),
  slot: text("slot").notNull().default("morning"),
  nextDate: date("next_date", { mode: "string" }).notNull(),
  pausedUntil: date("paused_until", { mode: "string" }),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const orders = pgTable(
  "orders",
  {
    id: serial("id").primaryKey(),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    deliveryDate: date("delivery_date", { mode: "string" }).notNull(),
    slot: text("slot").notNull().default("morning"),
    jars: integer("jars").notNull(),
    empties: integer("empties").notNull().default(0),
    unitPrice: integer("unit_price").notNull().default(0),
    deliveryCharge: integer("delivery_charge").notNull().default(0),
    depositDue: integer("deposit_due").notNull().default(0),
    status: text("status").notNull().default("new"),
    source: text("source").notNull().default("web"),
    notes: text("notes").notNull().default(""),
    subscriptionId: integer("subscription_id"),
    createdAt: createdAt(),
  },
  (t) => [index("orders_date_idx").on(t.deliveryDate), index("orders_customer_idx").on(t.customerId)],
);

export const deliveries = pgTable("deliveries", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id")
    .notNull()
    .unique()
    .references(() => orders.id, { onDelete: "cascade" }),
  staffName: text("staff_name").notNull().default(""),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }).defaultNow().notNull(),
  jarsDelivered: integer("jars_delivered").notNull().default(0),
  emptiesCollected: integer("empties_collected").notNull().default(0),
  cashCollected: integer("cash_collected").notNull().default(0),
  depositCollected: integer("deposit_collected").notNull().default(0),
});

export const jarLedger = pgTable(
  "jar_ledger",
  {
    id: serial("id").primaryKey(),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    change: integer("change").notNull(),
    reason: text("reason").notNull(),
    depositAmount: integer("deposit_amount").notNull().default(0),
    date: date("date", { mode: "string" }).notNull(),
    note: text("note").notNull().default(""),
    orderId: integer("order_id"),
    createdAt: createdAt(),
  },
  (t) => [index("ledger_customer_idx").on(t.customerId)],
);

export const payments = pgTable(
  "payments",
  {
    id: serial("id").primaryKey(),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    orderId: integer("order_id"),
    amount: integer("amount").notNull(),
    method: text("method").notNull().default("cash"),
    trxId: text("trx_id").notNull().default(""),
    date: date("date", { mode: "string" }).notNull(),
    status: text("status").notNull().default("verified"),
    note: text("note").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("payments_customer_idx").on(t.customerId)],
);

export const settings = pgTable("settings", {
  id: integer("id").primaryKey(),
  businessName: text("business_name").notNull().default("নাচোল ২০ লিটার জার পানি"),
  measuredLph: integer("measured_lph").notNull().default(120),
  hoursPerDay: integer("hours_per_day").notNull().default(12),
  tankLitres: integer("tank_litres").notNull().default(0),
  safetyMargin: integer("safety_margin").notNull().default(4),
  capOverride: integer("cap_override"),
  defaultPrice: integer("default_price").notNull().default(35),
  depositPerJar: integer("deposit_per_jar").notNull().default(200),
  stairChargePerJar: integer("stair_charge_per_jar").notNull().default(5),
  stairFromFloor: integer("stair_from_floor").notNull().default(3),
  maxJarsOut: integer("max_jars_out").notNull().default(10),
  sameDayCutoffHour: integer("same_day_cutoff_hour").notNull().default(14),
  ordersOpen: boolean("orders_open").notNull().default(true),
  adminPhone: text("admin_phone").notNull().default(""),
  adminWhatsapp: text("admin_whatsapp").notNull().default(""),
  whatsappEnabled: boolean("whatsapp_enabled").notNull().default(true),
  bkashNumber: text("bkash_number").notNull().default(""),
  nagadNumber: text("nagad_number").notNull().default(""),
  retentionNote: text("retention_note").notNull().default(""),
});

export const productionLog = pgTable("production_log", {
  id: serial("id").primaryKey(),
  date: date("date", { mode: "string" }).notNull(),
  machineHours: doublePrecision("machine_hours").notNull().default(0),
  litresProduced: integer("litres_produced").notNull().default(0),
  jarsFilled: integer("jars_filled").notNull().default(0),
  jarsRejected: integer("jars_rejected").notNull().default(0),
  note: text("note").notNull().default(""),
});

export const washLog = pgTable("wash_log", {
  id: serial("id").primaryKey(),
  date: date("date", { mode: "string" }).notNull(),
  batch: text("batch").notNull().default(""),
  jarsWashed: integer("jars_washed").notNull().default(0),
  jarsRejected: integer("jars_rejected").notNull().default(0),
  staffName: text("staff_name").notNull().default(""),
  note: text("note").notNull().default(""),
});

export const stockEntries = pgTable("stock_entries", {
  id: serial("id").primaryKey(),
  date: date("date", { mode: "string" }).notNull(),
  filledJars: integer("filled_jars").notNull().default(0),
  tankLitres: integer("tank_litres").notNull().default(0),
  supplier: text("supplier").notNull().default(""),
  note: text("note").notNull().default(""),
  createdAt: createdAt(),
});

export const labTests = pgTable("lab_tests", {
  id: serial("id").primaryKey(),
  date: date("date", { mode: "string" }).notNull(),
  sampleStage: text("sample_stage").notNull().default("raw"),
  labName: text("lab_name").notNull().default(""),
  parameters: text("parameters").notNull().default(""),
  result: text("result").notNull().default("pending"),
  fileUrl: text("file_url").notNull().default(""),
  publicVisible: boolean("public_visible").notNull().default(false),
});

export const maintenance = pgTable("maintenance", {
  id: serial("id").primaryKey(),
  item: text("item").notNull(),
  lastChangedOn: date("last_changed_on", { mode: "string" }),
  nextDueOn: date("next_due_on", { mode: "string" }),
  criteria: text("criteria").notNull().default(""),
  note: text("note").notNull().default(""),
});

export const expenses = pgTable("expenses", {
  id: serial("id").primaryKey(),
  date: date("date", { mode: "string" }).notNull(),
  category: text("category").notNull().default("other"),
  amount: integer("amount").notNull(),
  note: text("note").notNull().default(""),
});

export const smsLog = pgTable("sms_log", {
  id: serial("id").primaryKey(),
  phone: text("phone").notNull(),
  message: text("message").notNull(),
  kind: text("kind").notNull().default("general"),
  status: text("status").notNull().default("simulated"),
  createdAt: createdAt(),
});

export const otpCodes = pgTable("otp_codes", {
  id: serial("id").primaryKey(),
  phone: text("phone").notNull(),
  codeHash: text("code_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  attempts: integer("attempts").notNull().default(0),
  createdAt: createdAt(),
});

export const objections = pgTable(
  "objections",
  {
    id: serial("id").primaryKey(),
    customerId: integer("customer_id").references(() => customers.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    category: text("category").notNull().default("other"),
    subject: text("subject").notNull(),
    message: text("message").notNull(),
    status: text("status").notNull().default("new"),
    adminNote: text("admin_note").notNull().default(""),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("objections_status_idx").on(t.status), index("objections_customer_idx").on(t.customerId)],
);

export const orderNotifications = pgTable(
  "order_notifications",
  {
    id: serial("id").primaryKey(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    channel: text("channel").notNull(),
    provider: text("provider").notNull().default("internal"),
    recipient: text("recipient").notNull().default(""),
    message: text("message").notNull(),
    status: text("status").notNull().default("unread"),
    providerMessageId: text("provider_message_id").notNull().default(""),
    error: text("error").notNull().default(""),
    attempts: integer("attempts").notNull().default(0),
    readAt: timestamp("read_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("order_notifications_order_idx").on(t.orderId),
    index("order_notifications_channel_status_idx").on(t.channel, t.status),
  ],
);
