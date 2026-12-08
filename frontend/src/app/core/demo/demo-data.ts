import { User } from '../../features/users/user.models';
import { LoginResponse } from '../auth/auth.models';
import { AssetForm } from '../../features/assets/asset.models';

export const USERS: User[] = [
  {
    id: 1,
    name: 'Khova Krishna',
    surname: 'Pilato',
    email: 'krishnak.pilato@gmail.com',
    role: 'ADMINISTRATOR',
    enabled: true,
  },
  {
    id: 2,
    name: 'Giulia',
    surname: 'Rossi',
    email: 'giulia.rossi@example.com',
    role: 'ADMINISTRATOR',
    enabled: true,
  },
  {
    id: 3,
    name: 'Arjun',
    surname: 'Sharma',
    email: 'arjun.sharma@example.com',
    role: 'USER',
    enabled: false,
  },
  {
    id: 4,
    name: 'Marco',
    surname: 'Bianchi',
    email: 'marco.bianchi@example.com',
    role: 'USER',
    enabled: true,
  },
  {
    id: 5,
    name: 'Priya',
    surname: 'Iyer',
    email: 'priya.iyer@example.com',
    role: 'MANAGER',
    enabled: false,
  },
];

export const DEMO_SESSION: LoginResponse = {
  token: 'demo',
  user: {
    id: 2,
    name: 'Giulia',
    surname: 'Rossi',
    email: 'giulia.rossi@example.com',
    role: 'ADMINISTRATOR',
  },
};

/**
 * Assets saved in the demo, so the map shows pins from the start. They are register
 * entries in Alessandria, placed with Nominatim at their listed addresses.
 */
const ALESSANDRIA = { region: 'Piemonte', province: 'Alessandria', municipality: 'Alessandria', istatCode: '006003' };
export const SAVED_FORMS: AssetForm[] = ([
  [3618, 'Palazzo Municipale', 'piazza della Libertà', 1, 44.912718, 8.615511],
  [3619, 'Palazzo Ghilini', 'piazza della Libertà', 17, 44.91286, 8.616903],
  [3632, 'Facciata del palazzo Ghilini Sambuy', 'via Dante Alighieri', 4, 44.91296, 8.619729],
  [3645, 'Sinagoga di Alessandria', 'via Milano', 7, 44.914176, 8.614024],
  [3647, 'Ex Carcere di via Parma', 'via Parma', 19, 44.911536, 8.620323],
  [3649, 'Palazzo Perboni', 'via Pontida', 17, 44.912511, 8.619516],
  [3652, 'Chiesa di Santa Maria di Castello', 'piazza Santa Maria di Castello', 0, 44.917631, 8.615216],
  [3656, 'Casa con porticato', 'via Verona', 18, 44.918469, 8.616875],
  [3657, 'Palazzo Trotti Bentivoglio', 'via Vescovado', 26, 44.915414, 8.614394],
  [3666, 'Villa Delavo', 'via Genova', 8, 44.888236, 8.677295],
  [3669, 'Villa Gorla e parco annesso', 'via Pavia', 24, 44.930526, 8.612282],
] as const).map(([goodID, goodNaming, address, number, latitude, longitude], index) => ({
  ...ALESSANDRIA, id: index + 1, goodID, goodNaming, address, number, latitude, longitude,
}));
