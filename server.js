import { closeConnections } from "./lib/db-pool";

process.on('SIGINT', async () => {
  console.log('Received SIGINT. Shutting down gracefully...');
  await closeConnections();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('Received SIGTERM. Shutting down gracefully...');
  await closeConnections();
  process.exit(0);
}); 