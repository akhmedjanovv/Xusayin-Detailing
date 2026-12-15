// Ma'lumotlar bazasi tuzilmasi. Har bir buyruq alohida bajariladi (idempotent).
// Bu fayl oddiy JavaScript — uni build skripti ham ishlatadi.

export const SCHEMA_VERSION = 5;

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS meta (
    key text PRIMARY KEY,
    value jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS settings (
    id int PRIMARY KEY DEFAULT 1,
    data jsonb NOT NULL DEFAULT '{}'::jsonb,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS users (
    id bigint PRIMARY KEY,
    first_name text NOT NULL DEFAULT '',
    last_name text NOT NULL DEFAULT '',
    username text NOT NULL DEFAULT '',
    photo_url text NOT NULL DEFAULT '',
    phone text NOT NULL DEFAULT '',
    language_code text NOT NULL DEFAULT '',
    role text NOT NULL DEFAULT 'client',
    can_message boolean NOT NULL DEFAULT false,
    blocked_bot boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS cars (
    id serial PRIMARY KEY,
    user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    model text NOT NULL,
    car_class text NOT NULL,
    plate text NOT NULL DEFAULT '',
    color text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS cars_user_idx ON cars(user_id)`,
  `CREATE TABLE IF NOT EXISTS services (
    id serial PRIMARY KEY,
    category text NOT NULL DEFAULT 'extra',
    name text NOT NULL,
    short text NOT NULL DEFAULT '',
    description text NOT NULL DEFAULT '',
    duration_min int NOT NULL DEFAULT 60,
    prices jsonb NOT NULL DEFAULT '{}'::jsonb,
    image_id text,
    popular boolean NOT NULL DEFAULT false,
    active boolean NOT NULL DEFAULT true,
    sort int NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS bookings (
    id serial PRIMARY KEY,
    user_id bigint,
    client_name text NOT NULL,
    client_phone text NOT NULL,
    car_model text NOT NULL DEFAULT '',
    car_class text NOT NULL,
    car_plate text NOT NULL DEFAULT '',
    car_color text NOT NULL DEFAULT '',
    items jsonb NOT NULL DEFAULT '[]'::jsonb,
    total int NOT NULL DEFAULT 0,
    duration_min int NOT NULL DEFAULT 0,
    start_at timestamptz NOT NULL,
    end_at timestamptz NOT NULL,
    blocks jsonb NOT NULL DEFAULT '[]'::jsonb,
    status text NOT NULL,
    deposit_amount int NOT NULL DEFAULT 0,
    deposit_status text NOT NULL DEFAULT 'none',
    receipt_image_id text,
    deposit_note text NOT NULL DEFAULT '',
    deposit_paid_at timestamptz,
    hold_expires_at timestamptz,
    comment text NOT NULL DEFAULT '',
    admin_note text NOT NULL DEFAULT '',
    cancel_reason text NOT NULL DEFAULT '',
    cancelled_by text NOT NULL DEFAULT '',
    cancelled_at timestamptz,
    done_at timestamptz,
    source text NOT NULL DEFAULT 'app',
    reminded_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS bookings_start_idx ON bookings(start_at)`,
  `CREATE INDEX IF NOT EXISTS bookings_user_idx ON bookings(user_id)`,
  `CREATE INDEX IF NOT EXISTS bookings_status_idx ON bookings(status)`,
  `CREATE TABLE IF NOT EXISTS booking_log (
    id serial PRIMARY KEY,
    booking_id int NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    at timestamptz NOT NULL DEFAULT now(),
    actor text NOT NULL DEFAULT '',
    action text NOT NULL,
    note text NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS booking_log_idx ON booking_log(booking_id)`,
  `CREATE TABLE IF NOT EXISTS booking_photos (
    id serial PRIMARY KEY,
    booking_id int NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    image_id text NOT NULL,
    sent boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS booking_photos_idx ON booking_photos(booking_id)`,
  `CREATE TABLE IF NOT EXISTS images (
    id text PRIMARY KEY,
    kind text NOT NULL,
    mime text NOT NULL DEFAULT 'image/jpeg',
    data text,
    file_id text,
    width int NOT NULL DEFAULT 0,
    height int NOT NULL DEFAULT 0,
    size int NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS portfolio (
    id serial PRIMARY KEY,
    title text NOT NULL DEFAULT '',
    category text NOT NULL DEFAULT '',
    before_image_id text,
    after_image_id text NOT NULL,
    sort int NOT NULL DEFAULT 0,
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS reviews (
    id serial PRIMARY KEY,
    booking_id int UNIQUE REFERENCES bookings(id) ON DELETE SET NULL,
    user_id bigint,
    author_name text NOT NULL DEFAULT '',
    rating int NOT NULL,
    text text NOT NULL DEFAULT '',
    reply text NOT NULL DEFAULT '',
    visible boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS staff_invites (
    token text PRIMARY KEY,
    role text NOT NULL,
    created_by bigint,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    used_by bigint,
    used_at timestamptz
  )`,
  `CREATE TABLE IF NOT EXISTS broadcasts (
    id serial PRIMARY KEY,
    text text NOT NULL,
    image_id text,
    photo_file_id text,
    with_button boolean NOT NULL DEFAULT true,
    status text NOT NULL DEFAULT 'sending',
    total int NOT NULL DEFAULT 0,
    sent int NOT NULL DEFAULT 0,
    failed int NOT NULL DEFAULT 0,
    cursor bigint NOT NULL DEFAULT 0,
    created_by bigint,
    created_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz
  )`,
  `CREATE TABLE IF NOT EXISTS notif_msgs (
    id serial PRIMARY KEY,
    booking_id int NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    chat_id bigint NOT NULL,
    message_id int NOT NULL,
    kind text NOT NULL,
    has_photo boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS notif_msgs_idx ON notif_msgs(booking_id)`,
  // Kirim-chiqim: bo'limlar va qo'lda kiritilgan amaliyotlar (xizmatlar kirimi bookings'dan hisoblanadi)
  `CREATE TABLE IF NOT EXISTS fin_categories (
    id serial PRIMARY KEY,
    kind text NOT NULL,
    name text NOT NULL,
    icon text NOT NULL DEFAULT 'tag',
    sort int NOT NULL DEFAULT 0,
    archived boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS fin_entries (
    id serial PRIMARY KEY,
    kind text NOT NULL,
    category_id int REFERENCES fin_categories(id) ON DELETE SET NULL,
    amount bigint NOT NULL,
    day date NOT NULL,
    note text NOT NULL DEFAULT '',
    created_by bigint,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS fin_entries_day_idx ON fin_entries(day)`,
  `CREATE INDEX IF NOT EXISTS fin_entries_cat_idx ON fin_entries(category_id)`,
  // v5: mashina turlari ikkita — eski «Jip/SUV» va «Miniven» krossoverga o'tadi
  `UPDATE cars SET car_class = 'crossover' WHERE car_class IN ('suv', 'minivan')`,
  `UPDATE bookings SET car_class = 'crossover' WHERE car_class IN ('suv', 'minivan')`,
  `UPDATE services SET prices = prices - 'suv' - 'minivan' WHERE prices ?| array['suv', 'minivan']`,
];
