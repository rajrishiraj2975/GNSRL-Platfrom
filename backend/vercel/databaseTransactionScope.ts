import type { Transaction } from "@libsql/client";
import { AsyncLocalStorage } from "node:async_hooks";

const transactionScope = new AsyncLocalStorage<Transaction>();

export const getActiveDatabaseTransaction = () => transactionScope.getStore();

export const runWithDatabaseTransaction = <Result>(
  transaction: Transaction,
  work: () => Promise<Result>,
) => transactionScope.run(transaction, work);
