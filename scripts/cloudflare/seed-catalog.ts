import { seedCatalog } from '../../server/lab/core';
import {db} from '../../server/config';
await seedCatalog();await db.$disconnect();
