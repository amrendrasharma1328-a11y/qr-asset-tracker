// import pg from 'pg';
// import 'dotenv/config';

// export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
// export const query = (text, params) => pool.query(text, params);

import pg from 'pg';
import 'dotenv/config';

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
    throw new Error(
        'DATABASE_URL is missing. Please check server/.env'
    );
}

export const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
    max: 10
});

// Database connection errors
pool.on('error', (err) => {
    console.error('POSTGRES DATABASE ERROR:', err.message);
});

// Query helper
export const query = async (text, params) => {
    try {
        return await pool.query(text, params);
    } catch (error) {
        console.error('DATABASE QUERY FAILED:', error.message);
        console.error('DATABASE ERROR CODE:', error.code);
        throw error;
    }
};

// Test database connection
export const checkDatabaseConnection = async () => {
    try {
        const result = await pool.query('SELECT NOW()');

        console.log(
            'PostgreSQL connected successfully:',
            result.rows[0].now
        );

        return true;
    } catch (error) {
        console.error('POSTGRES CONNECTION FAILED:', error.message);
        throw error;
    }
};
