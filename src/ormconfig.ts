import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';
dotenv.config();

export const AppDataSource = new DataSource({
  type: 'postgres', 
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  username: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASS || 'postgres',
  database: process.env.DB_NAME || 'event_management',
  synchronize: true, // Set to false in production
  logging: false,
  entities: [__dirname + '/entities/*.{ts,js}'],
  migrations: [__dirname + '/src/migrations/*.{ts,js}'],
  subscribers: [],
}); 