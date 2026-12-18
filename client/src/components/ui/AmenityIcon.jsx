import {
  Armchair,
  Bath,
  Camera,
  Car,
  Coffee,
  Cross,
  Droplets,
  Lightbulb,
  Package,
  Shirt,
  ShowerHead,
  Snowflake,
} from 'lucide-react';

const icons = {
  parking: Car,
  floodlights: Lightbulb,
  drinking_water: Droplets,
  washroom: Bath,
  changing_room: Shirt,
  showers: ShowerHead,
  seating: Armchair,
  cafeteria: Coffee,
  first_aid: Cross,
  equipment_rental: Package,
  air_conditioning: Snowflake,
  cctv: Camera,
};

export default function AmenityIcon({ amenity, className = 'h-4 w-4' }) {
  const Icon = icons[amenity] || Package;
  return <Icon className={className} />;
}
