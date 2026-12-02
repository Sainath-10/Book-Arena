import { MongoMemoryServer } from 'mongodb-memory-server';

const port = Number(process.env.MEMORY_DB_PORT || 27018);

const server = await MongoMemoryServer.create({
  instance: {
    port,
    dbName: 'bookarena',
  },
});

console.log('');
console.log('[dev-db] In-memory MongoDB is running.');
console.log(`[dev-db] MONGODB_URI=${server.getUri()}`);
console.log('[dev-db] Keep this process running while you use the app.');
console.log('');

async function stop() {
  await server.stop();
  process.exit(0);
}

process.on('SIGINT', stop);
process.on('SIGTERM', stop);

// Keep the process alive.
setInterval(() => {}, 60 * 60 * 1000);
