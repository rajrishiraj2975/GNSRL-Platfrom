import { type InArgs, type InStatement, type Row } from "@libsql/client/web";
import { getDatabaseClient } from "./databaseClient";
import { getActiveDatabaseTransaction, runWithDatabaseTransaction } from "./databaseTransactionScope";
import { prepareSiteDatabase } from "./siteDatabase";
import { ensureMemberProfileColumns, migrateMemberPositionCodes } from "./memberSchema";
import { operationalSchema } from "./databaseSchema";
import { seedDefaults } from "./databaseSeeds";
import { runNumberedMigrations } from "./databaseMigrations";

let initialized: Promise<void> | undefined;

export const getDatabase = () => getDatabaseClient();

const prepareApplicationDatabase = async () => {
  if (!initialized) {
    initialized = (async () => {
      const client = getDatabase();
      await client.batch(operationalSchema, "write");
      await ensureMemberProfileColumns(client);
      await runNumberedMigrations(client);
      await seedDefaults(client);
      await migrateMemberPositionCodes(client);
    })().catch((error) => {
      initialized = undefined;
      throw error;
    });
  }
  return initialized;
};

export const prepareDatabase = async () => {
  await prepareSiteDatabase();
  await prepareApplicationDatabase();
};

/**
 * Runs all database helpers called by work on one interactive write transaction.
 * AsyncLocalStorage keeps concurrent requests isolated and makes existing modular
 * handlers participate without accepting or importing a database connection.
 */
export const withDatabaseTransaction = async <Result>(work: () => Promise<Result>) => {
  await prepareDatabase();
  if (getActiveDatabaseTransaction()) return work();
  const transaction = await getDatabase().transaction("write");
  try {
    const result = await runWithDatabaseTransaction(transaction, work);
    await transaction.commit();
    return result;
  } catch (error) {
    await transaction.rollback();
    throw error;
  } finally {
    transaction.close();
  }
};

export const execute = async (sql: string, args: InArgs = []) => {
  await prepareApplicationDatabase();
  return (getActiveDatabaseTransaction() ?? getDatabase()).execute({ sql, args });
};

export const executeBatch = async (statements: InStatement[]) => {
  await prepareApplicationDatabase();
  if (!statements.length) return [];
  const transaction = getActiveDatabaseTransaction();
  return transaction ? transaction.batch(statements) : getDatabase().batch(statements, "write");
};

export const rows = async (sql: string, args: InArgs = []) => (await execute(sql, args)).rows;

export const firstRow = async (sql: string, args: InArgs = []) => (await rows(sql, args))[0];

export const numberValue = (value: Row[string]) => Number(value ?? 0);
export const stringValue = (value: Row[string]) => String(value ?? "");
export const booleanFromDb = (value: Row[string]) => Boolean(numberValue(value));
