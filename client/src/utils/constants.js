export const SPORTS = [
  { key: 'football', label: 'Football' },
  { key: 'cricket', label: 'Cricket' },
  { key: 'box_cricket', label: 'Box Cricket' },
  { key: 'badminton', label: 'Badminton' },
  { key: 'basketball', label: 'Basketball' },
  { key: 'tennis', label: 'Tennis' },
  { key: 'pickleball', label: 'Pickleball' },
  { key: 'padel', label: 'Padel' },
  { key: 'volleyball', label: 'Volleyball' },
  { key: 'table_tennis', label: 'Table Tennis' },
];

export const SPORT_LABELS = Object.fromEntries(
  SPORTS.map((sport) => [sport.key, sport.label])
);

export const AMENITIES = [
  { key: 'parking', label: 'Parking' },
  { key: 'floodlights', label: 'Floodlights' },
  { key: 'drinking_water', label: 'Drinking Water' },
  { key: 'washroom', label: 'Washroom' },
  { key: 'changing_room', label: 'Changing Room' },
  { key: 'showers', label: 'Showers' },
  { key: 'seating', label: 'Seating' },
  { key: 'cafeteria', label: 'Cafeteria' },
  { key: 'first_aid', label: 'First Aid' },
  { key: 'equipment_rental', label: 'Equipment Rental' },
  { key: 'air_conditioning', label: 'Air Conditioning' },
  { key: 'cctv', label: 'CCTV' },
];

export const AMENITY_LABELS = Object.fromEntries(
  AMENITIES.map((amenity) => [amenity.key, amenity.label])
);

export const DEFAULT_FACILITY_IMAGE = '/images/default-facility.svg';

export const BOOKING_HOLD_MINUTES = 5;

export const MAX_COURT_PRICE_RUPEES = 20000;

export const MAX_COURT_PRICE_PAISE = MAX_COURT_PRICE_RUPEES * 100;

export const OPEN_DAYS = [
  { value: 0, label: 'Sun' },
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
];

export const TIME_OPTIONS = Array.from({ length: 35 }, (_, index) => {
  const totalMinutes = 6 * 60 + index * 30;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
});

export const SLOT_DURATIONS = [30, 60, 90, 120];

export const ENVIRONMENTS = ['indoor', 'outdoor'];

export const CANCELLATION_POLICY =
  'Free cancellation any time before the slot starts. No online payment is collected on Book Arena, so cancelling a booking never charges you.';
