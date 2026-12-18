import prisma from '../../shared/db/prisma';
import { CreateTaskListInput, UpdateTaskListInput } from './taskList.types';

export async function getAllLists() {
  const lists = await prisma.taskList.findMany({
    include: {
      _count: { select: { tasks: true } },
    },
    orderBy: { sortOrder: 'asc' },
  });

  return lists.map((list) => ({
    id: list.id,
    name: list.name,
    icon: list.icon,
    color: list.color,
    sortOrder: list.sortOrder,
    keyPrefix: list.keyPrefix,
    taskCount: list._count.tasks,
    createdAt: list.createdAt,
    updatedAt: list.updatedAt,
  }));
}

// The default ticket prefix: the first three letters of the name when they are all letters, otherwise TSK
export function defaultPrefix(name: string) {
  const first = name.trim().slice(0, 3).toUpperCase();
  return /^[A-Z]{3}$/.test(first) ? first : 'TSK';
}

export async function createList(data: CreateTaskListInput) {
  return prisma.taskList.create({ data: { ...data, keyPrefix: data.keyPrefix ?? defaultPrefix(data.name) } });
}

// A new prefix only applies to tickets created from now on; existing ticket ids never change.
export async function updateList(id: number, data: UpdateTaskListInput) {
  return prisma.taskList.update({ where: { id }, data });
}

export async function deleteList(id: number) {
  return prisma.taskList.delete({ where: { id } });
}
