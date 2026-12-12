import mongoose from 'mongoose';
import { pathToFileURL } from 'url';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import Booking from '../src/models/Booking.js';
import Court from '../src/models/Court.js';
import Facility from '../src/models/Facility.js';
import Review from '../src/models/Review.js';
import User from '../src/models/User.js';
import { generateOccupancyKeys } from '../src/utils/slotTime.js';
import {
  addDaysToDateString,
  getIstDateString,
  parseIstDateTime,
} from '../src/utils/slotTime.js';
import { recalculateFacilityStats } from '../src/services/facilityStats.service.js';
import { normalizeUsername } from '../src/utils/validation.js';
import { BOOKING_HOLD_MS } from '../src/utils/constants.js';

const images = {
  football:
    'https://images.unsplash.com/photo-1522778119026-d647f0596c20?auto=format&fit=crop&w=1400&q=80',
  footballNight:
    'https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1400&q=80',
  cricket:
    'https://images.unsplash.com/photo-1531415074968-036ba1b575da?auto=format&fit=crop&w=1400&q=80',
  cricketStadium:
    'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=1400&q=80',
  badminton:
    'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=1400&q=80',
  basketball:
    'https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=1400&q=80',
  tennis:
    'https://images.unsplash.com/photo-1554068865-24cecd4e34b8?auto=format&fit=crop&w=1400&q=80',
  tennisCourt:
    'https://images.unsplash.com/photo-1595435934249-5df7ed86e1c0?auto=format&fit=crop&w=1400&q=80',
  multiSport:
    'https://images.unsplash.com/photo-1547347298-4074fc3086f0?auto=format&fit=crop&w=1400&q=80',
  volleyball:
    'https://images.unsplash.com/photo-1612872087720-bb876e2e67d1?auto=format&fit=crop&w=1400&q=80',
  volleyballClose:
    'https://images.unsplash.com/photo-1592656094267-764a45160876?auto=format&fit=crop&w=1400&q=80',
  badmintonRacket:
    'https://images.unsplash.com/photo-1613918431703-aa50889e3be9?auto=format&fit=crop&w=1400&q=80',
  tableTennis:
    'https://images.unsplash.com/photo-1534158914592-062992fbe900?auto=format&fit=crop&w=1400&q=80',
  basketballHoop:
    'https://images.unsplash.com/photo-1518063319789-7217e6706b04?auto=format&fit=crop&w=1400&q=80',
  footballs:
    'https://images.unsplash.com/photo-1551958219-acbc608c6377?auto=format&fit=crop&w=1400&q=80',
};

const facilitiesData = [
  {
    name: 'Kickoff Turf Arena',
    area: 'Gachibowli',
    city: 'Hyderabad',
    pincode: '500032',
    description:
      'A premium floodlit football turf with fresh artificial grass, wide sidelines and a lively evening crowd. Perfect for five-a-side and seven-a-side games.',
    phone: '9876543210',
    images: [images.football, images.footballNight, images.footballs],
    amenities: ['parking', 'floodlights', 'drinking_water', 'washroom', 'changing_room', 'seating'],
    rules: 'No metal studs. Carry your own bibs. Please arrive 10 minutes before your slot.',
    coordinates: [78.3489, 17.4401],
    courts: [
      { name: 'Turf A', sport: 'football', environment: 'outdoor', surface: 'Artificial grass', capacity: 14, priceRupees: 1200, duration: 60 },
      { name: 'Turf B', sport: 'football', environment: 'outdoor', surface: 'Artificial grass', capacity: 10, priceRupees: 900, duration: 60 },
      { name: 'Cricket Net 1', sport: 'box_cricket', environment: 'outdoor', surface: 'Synthetic', capacity: 12, priceRupees: 800, duration: 60 },
    ],
  },
  {
    name: 'SmashPoint Badminton Club',
    area: 'Madhapur',
    city: 'Hyderabad',
    pincode: '500081',
    description:
      'Six wooden badminton courts with tournament-grade lighting, air conditioning and a comfortable viewing area. Shuttlecocks and racquets are available on request.',
    phone: '9876543211',
    images: [images.badminton, images.badmintonRacket, images.tableTennis],
    amenities: ['parking', 'air_conditioning', 'drinking_water', 'washroom', 'changing_room', 'equipment_rental', 'seating'],
    rules: 'Non-marking shoes only. Please book a minimum of one hour during peak evenings.',
    coordinates: [78.3915, 17.4483],
    courts: [
      { name: 'Court 1', sport: 'badminton', environment: 'indoor', surface: 'Wooden', capacity: 4, priceRupees: 500, duration: 60 },
      { name: 'Court 2', sport: 'badminton', environment: 'indoor', surface: 'Wooden', capacity: 4, priceRupees: 500, duration: 60 },
      { name: 'Table 1', sport: 'table_tennis', environment: 'indoor', surface: 'Synthetic', capacity: 4, priceRupees: 300, duration: 60 },
    ],
  },
  {
    name: 'Hoop District',
    area: 'Kondapur',
    city: 'Hyderabad',
    pincode: '500084',
    description:
      'An indoor basketball court built for pickup games and practice sessions, with a sprung floor, glass backboards and bright overhead lighting.',
    phone: '9876543212',
    images: [images.basketball, images.basketballHoop],
    amenities: ['parking', 'drinking_water', 'washroom', 'changing_room', 'seating', 'first_aid'],
    rules: 'No dunking on the side rims. Bring clean indoor shoes.',
    coordinates: [78.3642, 17.4622],
    courts: [
      { name: 'Main Court', sport: 'basketball', environment: 'indoor', surface: 'Wooden', capacity: 10, priceRupees: 1000, duration: 60 },
      { name: 'Practice Half', sport: 'basketball', environment: 'indoor', surface: 'Wooden', capacity: 6, priceRupees: 600, duration: 60 },
    ],
  },
  {
    name: 'Baseline Tennis Academy',
    area: 'Jubilee Hills',
    city: 'Hyderabad',
    pincode: '500033',
    description:
      'Two well-maintained hard tennis courts with coaching available on weekday mornings. Ideal for singles, doubles and after-work practice.',
    phone: '9876543213',
    images: [images.tennis, images.tennisCourt],
    amenities: ['parking', 'floodlights', 'drinking_water', 'washroom', 'seating', 'equipment_rental'],
    rules: 'Tennis shoes only. Coaching slots must be booked separately.',
    coordinates: [78.4074, 17.4239],
    courts: [
      { name: 'Court 1', sport: 'tennis', environment: 'outdoor', surface: 'Hard', capacity: 4, priceRupees: 700, duration: 60 },
      { name: 'Court 2', sport: 'tennis', environment: 'outdoor', surface: 'Hard', capacity: 4, priceRupees: 700, duration: 60 },
    ],
  },
  {
    name: 'Box Cricket Hub',
    area: 'Kukatpally',
    city: 'Hyderabad',
    pincode: '500072',
    description:
      'A fast-paced box cricket venue with high nets, good lighting and a scoreboard for friendly leagues. Popular for corporate tournaments and weekend games.',
    phone: '9876543214',
    images: [images.cricket, images.cricketStadium],
    amenities: ['parking', 'floodlights', 'drinking_water', 'washroom', 'seating', 'cafeteria'],
    rules: 'Tennis-ball cricket only. Team bookings must arrive together.',
    coordinates: [78.4115, 17.4948],
    courts: [
      { name: 'Box A', sport: 'box_cricket', environment: 'outdoor', surface: 'Synthetic', capacity: 12, priceRupees: 900, duration: 60 },
      { name: 'Box B', sport: 'box_cricket', environment: 'outdoor', surface: 'Synthetic', capacity: 12, priceRupees: 900, duration: 60 },
    ],
  },
  {
    name: 'PlayZone Multiplex',
    area: 'Hitec City',
    city: 'Hyderabad',
    pincode: '500081',
    description:
      'A multi-sport complex with football, badminton and basketball under one roof. Great for groups that want to mix sports in a single evening.',
    phone: '9876543215',
    images: [images.multiSport, images.badminton, images.footballNight],
    amenities: ['parking', 'floodlights', 'drinking_water', 'washroom', 'changing_room', 'cafeteria', 'first_aid', 'cctv'],
    rules: 'One responsible group lead per booking. Follow the sport-specific shoe rules.',
    coordinates: [78.3817, 17.4483],
    courts: [
      { name: 'Football Turf', sport: 'football', environment: 'outdoor', surface: 'Artificial grass', capacity: 12, priceRupees: 1100, duration: 60 },
      { name: 'Badminton Court', sport: 'badminton', environment: 'indoor', surface: 'Wooden', capacity: 4, priceRupees: 450, duration: 60 },
      { name: 'Basketball Court', sport: 'basketball', environment: 'indoor', surface: 'Wooden', capacity: 10, priceRupees: 950, duration: 60 },
    ],
  },
  {
    name: 'Ace Padel Club',
    area: 'Banjara Hills',
    city: 'Hyderabad',
    pincode: '500034',
    description:
      'Hyderabad’s boutique padel and pickleball destination with two glass courts, a shaded lounge and equipment rental for first-time players.',
    phone: '9876543216',
    images: [images.tennisCourt, images.tennis],
    amenities: ['parking', 'floodlights', 'drinking_water', 'washroom', 'seating', 'equipment_rental', 'cafeteria'],
    rules: 'Padel rackets can be rented at the front desk. No glass walls climbing.',
    coordinates: [78.4289, 17.4126],
    courts: [
      { name: 'Padel Court 1', sport: 'padel', environment: 'outdoor', surface: 'Synthetic', capacity: 4, priceRupees: 800, duration: 60 },
      { name: 'Pickleball Court', sport: 'pickleball', environment: 'outdoor', surface: 'Synthetic', capacity: 4, priceRupees: 600, duration: 60 },
    ],
  },
  {
    name: 'Spike Volleyball Arena',
    area: 'Secunderabad',
    city: 'Hyderabad',
    pincode: '500003',
    description:
      'A relaxed outdoor volleyball arena with a sand court and a covered seating deck. Popular for weekend community games and corporate socials.',
    phone: '9876543217',
    images: [images.volleyball, images.volleyballClose],
    amenities: ['parking', 'floodlights', 'drinking_water', 'washroom', 'seating', 'first_aid'],
    rules: 'No barefoot play on the sand court. Teams should bring their own ball.',
    coordinates: [78.4983, 17.4399],
    courts: [
      { name: 'Sand Court', sport: 'volleyball', environment: 'outdoor', surface: 'Sand', capacity: 12, priceRupees: 700, duration: 60 },
      { name: 'Practice Court', sport: 'volleyball', environment: 'outdoor', surface: 'Sand', capacity: 8, priceRupees: 500, duration: 60 },
    ],
  },
  {
    name: 'Skyline Sports Park',
    area: 'Financial District',
    city: 'Hyderabad',
    pincode: '500032',
    description:
      'A brand-new sports park with a football turf and two badminton courts. Currently awaiting review before opening to the public.',
    phone: '9876543218',
    images: [images.footballNight, images.badminton],
    amenities: ['parking', 'floodlights', 'drinking_water', 'washroom', 'changing_room'],
    rules: 'Opening soon. Timings may change during the first month.',
    coordinates: [78.3374, 17.4183],
    status: 'pending',
    courts: [
      { name: 'Turf 1', sport: 'football', environment: 'outdoor', surface: 'Artificial grass', capacity: 12, priceRupees: 1000, duration: 60 },
      { name: 'Badminton 1', sport: 'badminton', environment: 'indoor', surface: 'Wooden', capacity: 4, priceRupees: 450, duration: 60 },
    ],
  },
  {
    name: 'Deccan Cricket Nets',
    area: 'Miyapur',
    city: 'Hyderabad',
    pincode: '500049',
    description:
      'Three professionally maintained cricket nets with bowling machines, high netting and evening floodlights. Ideal for batting practice, coaching and weekend club sessions.',
    phone: '9876543219',
    images: [images.cricket, images.cricketStadium],
    amenities: ['parking', 'floodlights', 'drinking_water', 'washroom', 'changing_room', 'seating', 'equipment_rental'],
    rules: 'Non-marking shoes only inside the nets. Bowling machines must be booked with the net.',
    coordinates: [78.3567, 17.4969],
    courts: [
      { name: 'Cricket Net 1', sport: 'cricket', environment: 'outdoor', surface: 'Synthetic', capacity: 6, priceRupees: 700, duration: 60 },
      { name: 'Cricket Net 2', sport: 'cricket', environment: 'outdoor', surface: 'Synthetic', capacity: 6, priceRupees: 700, duration: 60 },
      { name: 'Cricket Net 3', sport: 'cricket', environment: 'outdoor', surface: 'Synthetic', capacity: 6, priceRupees: 550, duration: 60 },
    ],
  },
  {
    name: 'Manikonda Sports Park',
    area: 'Manikonda',
    city: 'Hyderabad',
    pincode: '500089',
    description:
      'A friendly neighbourhood sports park with a compact football turf, two badminton courts and a table tennis room. Affordable hourly slots make it a favourite for after-work games.',
    phone: '9876543220',
    images: [images.multiSport, images.badminton, images.tableTennis],
    amenities: ['parking', 'floodlights', 'drinking_water', 'washroom', 'seating', 'equipment_rental'],
    rules: 'Carry your own equipment. Football bookings include a match ball on request.',
    coordinates: [78.3812, 17.4023],
    courts: [
      { name: '5-a-side Turf', sport: 'football', environment: 'outdoor', surface: 'Artificial grass', capacity: 10, priceRupees: 750, duration: 60 },
      { name: 'Badminton 1', sport: 'badminton', environment: 'indoor', surface: 'Synthetic', capacity: 4, priceRupees: 350, duration: 60 },
      { name: 'Table 1', sport: 'table_tennis', environment: 'indoor', surface: 'Synthetic', capacity: 4, priceRupees: 250, duration: 60 },
    ],
  },
  {
    name: 'Nizampet Play Factory',
    area: 'Nizampet',
    city: 'Hyderabad',
    pincode: '500090',
    description:
      'A new neighbourhood venue preparing its turf and box cricket court for launch. The pending listing is used to test the admin approval flow.',
    phone: '9876543221',
    images: [images.football, images.cricket],
    amenities: ['parking', 'floodlights', 'drinking_water', 'washroom'],
    rules: 'Opening soon. Timings may change during the first month.',
    coordinates: [78.3786, 17.5156],
    status: 'pending',
    courts: [
      { name: 'Turf 1', sport: 'football', environment: 'outdoor', surface: 'Artificial grass', capacity: 10, priceRupees: 800, duration: 60 },
      { name: 'Box 1', sport: 'box_cricket', environment: 'outdoor', surface: 'Synthetic', capacity: 12, priceRupees: 650, duration: 60 },
    ],
  },
];

/**
 * Demo accounts. Every password is hashed by the User model on save; nothing is
 * ever written to the database in plaintext. The credentials are printed by the
 * seed and documented in the README.
 */
export const DEMO_ACCOUNTS = {
  hosts: [
    {
      key: 'rohan',
      name: 'Rohan Mehta',
      email: 'host@bookarena.dev',
      password: 'Host@12345',
      username: 'rohan_mehta',
      phone: '9876500001',
    },
    {
      key: 'priya',
      name: 'Priya Nair',
      email: 'priya@bookarena.dev',
      password: 'Host@12345',
      username: 'priya_nair',
      phone: '9876500003',
    },
  ],
  customers: [
    {
      name: 'Aarav Sharma',
      email: 'customer@bookarena.dev',
      password: 'Customer@12345',
      username: 'aarav_sharma',
      phone: '9876500002',
    },
    {
      name: 'Diya Kapoor',
      email: 'diya@bookarena.dev',
      password: 'Customer@12345',
      username: 'diya_kapoor',
      phone: '9876500004',
    },
    {
      name: 'Kabir Singh',
      email: 'kabir@bookarena.dev',
      password: 'Customer@12345',
      username: 'kabir_singh',
      phone: '9876500005',
    },
  ],
};

/** Slugs are stable so a re-run updates the same listing instead of cloning it. */
function slugify(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-');
}

/**
 * Creates or updates one demo account. Assigning the password on every run
 * keeps the documented demo credentials valid; the model's pre-save hook hashes
 * it, so the plaintext value never reaches MongoDB.
 */
async function upsertUser({ name, email, password, role, username, phone }) {
  let user = await User.findOne({ email });

  if (!user) {
    user = new User({ email });
  }

  user.name = name;
  user.email = email;
  user.password = password;
  user.role = role;
  user.username = username;
  user.normalizedUsername = normalizeUsername(username);
  user.phone = phone;
  user.isActive = true;

  await user.save();
  return user;
}

/**
 * Deletes only the rows this seed owns, identified by the seed booking-code
 * prefix. Real bookings, users, facilities and reviews are never removed, which
 * is why running the seed twice cannot create duplicate demo data.
 */
async function clearSeededBookings() {
  const stale = await Booking.find({
    $or: [
      { bookingCode: /^BK-DEMO-/ },
      // Codes created by earlier versions of this seed script.
      { bookingCode: /^BK-(SEED|PEND)/ },
    ],
  })
    .select('_id')
    .lean();

  if (!stale.length) return 0;

  const ids = stale.map((booking) => booking._id);
  await Review.deleteMany({ booking: { $in: ids } });
  await Booking.deleteMany({ _id: { $in: ids } });

  return ids.length;
}

export async function seed() {
  // This script prints demo passwords and writes demo listings. That is fine
  // for a disposable database and unacceptable for a real one, so production
  // has to opt in explicitly and still provides its own admin password.
  if (env.isProduction && process.env.ALLOW_SEED !== 'true') {
    throw new Error(
      'Refusing to seed with NODE_ENV=production. Set ALLOW_SEED=true only for a disposable database.'
    );
  }

  if (env.isProduction && !process.env.ADMIN_PASSWORD) {
    throw new Error('Set ADMIN_PASSWORD before seeding a production database.');
  }

  await connectDB();

  await Promise.all([
    User.init(),
    Facility.init(),
    Court.init(),
    Booking.init(),
    Review.init(),
  ]);

  await clearSeededBookings();

  const admin = await upsertUser({
    name: env.adminName,
    email: env.adminEmail,
    password: env.adminPassword,
    role: 'admin',
    username: 'bookarena_admin',
    phone: '9876500000',
  });

  const hosts = {};
  for (const host of DEMO_ACCOUNTS.hosts) {
    hosts[host.key] = await upsertUser({ ...host, role: 'host' });
  }

  const customers = [];
  for (const customer of DEMO_ACCOUNTS.customers) {
    customers.push(await upsertUser({ ...customer, role: 'customer' }));
  }

  const facilities = [];
  let courtTotal = 0;

  for (const [index, data] of facilitiesData.entries()) {
    const slug = slugify(data.name);
    const host = hosts[index % DEMO_ACCOUNTS.hosts.length === 0 ? 'rohan' : 'priya'];

    let facility = await Facility.findOne({ slug });

    if (!facility) {
      facility = new Facility({ slug });
    }

    facility.host = host._id;
    facility.name = data.name;
    facility.slug = slug;
    facility.description = data.description;
    facility.address = {
      line1: `${data.name} entrance`,
      area: data.area,
      city: data.city,
      state: 'Telangana',
      pincode: data.pincode,
    };
    facility.phone = data.phone;
    facility.location = { type: 'Point', coordinates: data.coordinates };
    facility.images = data.images.map((url, imageIndex) => ({
      url,
      publicId: `seed/${slug}-${imageIndex}`,
    }));
    facility.amenities = data.amenities;
    facility.rules = data.rules;
    facility.openingTime = '06:00';
    facility.closingTime = '23:00';
    facility.openDays = [0, 1, 2, 3, 4, 5, 6];
    facility.status = data.status || 'approved';
    facility.rejectionReason = '';

    await facility.save();

    const courts = [];
    for (const courtData of data.courts) {
      let court = await Court.findOne({
        facility: facility._id,
        name: courtData.name,
      });

      if (!court) {
        court = new Court({ facility: facility._id, name: courtData.name });
      }

      court.sport = courtData.sport;
      court.environment = courtData.environment;
      court.surface = courtData.surface;
      court.capacity = courtData.capacity;
      court.pricePerSlotPaise = courtData.priceRupees * 100;
      court.slotDurationMinutes = courtData.duration;
      court.isActive = true;

      await court.save();
      courts.push(court);
    }

    courtTotal += courts.length;
    facilities.push({ facility, courts });
  }

  const today = getIstDateString();
  const dayFromNow = (offset) => addDaysToDateString(today, offset);

  let bookingCounter = 0;
  let reviewTotal = 0;

  /**
   * One booking document covers a contiguous run of slots on one court. Codes
   * are deterministic (BK-DEMO-001…) so re-runs replace exactly these records.
   */
  async function createDemoBooking({
    facilityIndex,
    courtIndex = 0,
    dateOffset,
    time,
    slotCount = 1,
    customerIndex = 0,
    status = 'confirmed',
  }) {
    const entry = facilities[facilityIndex];
    const court = entry.courts[courtIndex];
    const customer = customers[customerIndex];
    const startAt = parseIstDateTime(dayFromNow(dateOffset), time);
    const endAt = new Date(
      startAt.getTime() + court.slotDurationMinutes * slotCount * 60 * 1000
    );

    bookingCounter += 1;

    const expired = status === 'expired';
    const pending = status === 'pending';
    const cancelled = status === 'cancelled';

    const booking = await Booking.create({
      bookingCode: `BK-DEMO-${String(bookingCounter).padStart(3, '0')}`,
      customer: customer._id,
      facility: entry.facility._id,
      court: court._id,
      facilityName: entry.facility.name,
      courtName: court.name,
      sport: court.sport,
      startAt,
      endAt,
      durationMinutes: court.slotDurationMinutes * slotCount,
      pricePaise: court.pricePerSlotPaise * slotCount,
      currency: 'INR',
      status,
      // A pending hold is exactly the production five-minute hold; an expired
      // record keeps a past expiry so it can never be confirmed.
      expiresAt: pending
        ? new Date(Date.now() + BOOKING_HOLD_MS)
        : expired
          ? new Date(Date.now() - 10 * 60 * 1000)
          : null,
      cancelledBy: cancelled ? 'customer' : null,
      cancelledAt: cancelled ? new Date() : null,
      cancellationReason: cancelled ? 'Plans changed' : '',
      occupancyKeys: generateOccupancyKeys(startAt, endAt),
    });

    return booking;
  }

  // Past confirmed bookings, each reviewed by the customer who played.
  const reviewSeed = [
    {
      facilityIndex: 0,
      courtIndex: 0,
      dateOffset: -6,
      time: '18:00',
      customerIndex: 0,
      rating: 5,
      comment:
        'Excellent turf and lighting. The booking process was smooth and the staff were helpful.',
    },
    {
      facilityIndex: 1,
      courtIndex: 0,
      dateOffset: -5,
      time: '19:00',
      customerIndex: 1,
      rating: 4,
      comment:
        'Good wooden courts and reliable air conditioning. Shuttlecocks were available at the desk.',
    },
    {
      facilityIndex: 2,
      courtIndex: 0,
      dateOffset: -6,
      time: '20:00',
      customerIndex: 2,
      rating: 5,
      comment:
        'Great indoor court for a pickup game. Clean changing rooms and easy parking.',
    },
    {
      facilityIndex: 3,
      courtIndex: 0,
      dateOffset: -5,
      time: '07:00',
      customerIndex: 0,
      rating: 4,
      comment: 'Courts were in good shape and the morning slot was quiet. Would book again.',
    },
    {
      facilityIndex: 5,
      courtIndex: 0,
      dateOffset: -3,
      time: '17:00',
      customerIndex: 1,
      rating: 5,
      comment:
        'Perfect multi-sport venue for our group. We played football and badminton back to back.',
    },
    {
      facilityIndex: 6,
      courtIndex: 0,
      dateOffset: -3,
      time: '09:00',
      customerIndex: 2,
      rating: 4,
      comment: 'Boutique padel court with a shaded lounge. Racket rental made it easy to try.',
    },
  ];

  for (const review of reviewSeed) {
    const booking = await createDemoBooking(review);

    await Review.create({
      booking: booking._id,
      customer: booking.customer,
      facility: booking.facility,
      rating: review.rating,
      comment: review.comment,
    });
    reviewTotal += 1;
  }

  // Upcoming confirmed bookings across both hosts' facilities.
  await createDemoBooking({ facilityIndex: 0, courtIndex: 1, dateOffset: 1, time: '19:00', customerIndex: 0 });
  await createDemoBooking({ facilityIndex: 1, courtIndex: 1, dateOffset: 2, time: '07:00', slotCount: 2, customerIndex: 1 });
  await createDemoBooking({ facilityIndex: 4, courtIndex: 0, dateOffset: 3, time: '18:00', customerIndex: 2 });
  await createDemoBooking({ facilityIndex: 9, courtIndex: 0, dateOffset: 1, time: '06:00', customerIndex: 1 });

  // Cancelled, expired and currently-held bookings for the dashboard states.
  await createDemoBooking({ facilityIndex: 7, courtIndex: 0, dateOffset: 4, time: '19:00', customerIndex: 2, status: 'cancelled' });
  await createDemoBooking({ facilityIndex: 10, courtIndex: 0, dateOffset: 2, time: '18:00', customerIndex: 0, status: 'expired' });
  await createDemoBooking({ facilityIndex: 10, courtIndex: 1, dateOffset: 3, time: '18:00', customerIndex: 2, status: 'pending' });

  for (const entry of facilities) {
    await recalculateFacilityStats(entry.facility._id);
  }

  console.log('\nBook Arena seed complete.\n');
  console.log('Demo accounts:');
  console.log(`  Admin:      ${admin.email} / ${env.adminPassword}`);
  console.log(
    `  Host 1:     ${DEMO_ACCOUNTS.hosts[0].email} / ${DEMO_ACCOUNTS.hosts[0].password}`
  );
  console.log(
    `  Host 2:     ${DEMO_ACCOUNTS.hosts[1].email} / ${DEMO_ACCOUNTS.hosts[1].password}`
  );
  for (const customer of DEMO_ACCOUNTS.customers) {
    console.log(`  Customer:   ${customer.email} / ${customer.password}`);
  }
  console.log('');
  console.log('Dataset summary:');
  console.log(
    `  3 customer accounts, 2 host accounts, 1 admin (${await User.countDocuments()}) total accounts`
  );
  console.log(`  Facilities: ${facilities.length}`);
  console.log(`  Courts: ${courtTotal}`);
  console.log(`  Bookings: ${bookingCounter} (confirmed, cancelled, expired and pending)`);
  console.log(`  Reviews: ${reviewTotal}`);
  console.log('');
  console.log(
    'Re-running is safe: demo accounts and listings are updated in place and only'
  );
  console.log('seed-owned bookings are replaced. Real data is never deleted.\n');

  await disconnectDB();
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  seed().catch(async (error) => {
    console.error('Seed failed:', error);
    await mongoose.disconnect();
    process.exit(1);
  });
}
