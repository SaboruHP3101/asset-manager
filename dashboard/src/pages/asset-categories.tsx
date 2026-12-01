import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ListPlus,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { getAssetCategories } from "@/lib/asset-categories";
import type { AssetCategory } from "@/lib/asset-categories";
import AssetCategoryDialog from "@/components/asset-category-dialog";
import AssetCategoryDeleteDialog from "@/components/asset-category-delete-dialog";
import ExportExcelButton from "@/components/export-excel-button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/data-table";

type CategoryRow = AssetCategory & { depth: number; hasChildren: boolean };

export default function AssetCategoriesPage() {
  const [editing, setEditing] = useState<AssetCategory | null | undefined>();
  const [addingChildOf, setAddingChildOf] = useState<AssetCategory | null>(
    null
  );
  const [deleting, setDeleting] = useState<AssetCategory | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const categories = useQuery({
    queryKey: ["asset-categories"],
    queryFn: ({ signal }) => getAssetCategories(signal),
    retry: false,
    staleTime: 60_000,
  });

  const descendants = useMemo(() => {
    const descendants: AssetCategory[] = [];

    if (deleting) {
      const ids = new Set([deleting.id]);

      for (const parentId of ids) {
        for (const category of categories.data ?? []) {
          if (category.parentCategoryId === parentId && !ids.has(category.id)) {
            ids.add(category.id);
            descendants.push(category);
          }
        }
      }
    }

    return descendants;
  }, [deleting, categories.data]);

  // Duyệt cây theo thứ tự cha trước con, các danh mục cùng cấp sẽ sắp theo tên.
  const allRows = useMemo(() => {
    const rows: CategoryRow[] = [];
    const list = categories.data ?? [];
    const childrenOf = (parentId: string | null) =>
      list
        .filter((category) => category.parentCategoryId === parentId)
        .sort((a, b) => a.name.localeCompare(b.name, "vi"));

    const visit = (category: AssetCategory, depth: number) => {
      const children = childrenOf(category.id);

      rows.push({ ...category, depth, hasChildren: children.length > 0 });
      children.forEach((child) => visit(child, depth + 1));
    };

    childrenOf(null).forEach((root) => visit(root, 0));

    return rows;
  }, [categories.data]);

  const visibleRows = allRows.filter((row) => {
    let parentId = row.parentCategoryId;

    while (parentId) {
      if (!expanded.has(parentId)) return false;
      parentId =
        allRows.find((category) => category.id === parentId)
          ?.parentCategoryId ?? null;
    }

    return true;
  });

  const toggle = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);

      if (!next.delete(id)) next.add(id);

      return next;
    });

  const columns: DataTableColumn<CategoryRow>[] = [
    {
      id: "code",
      header: "Mã danh mục",
      cell: (category) => (
        <div
          className="flex items-center gap-1"
          style={{ paddingLeft: `${category.depth * 1.25}rem` }}
        >
          {category.hasChildren ? (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={expanded.has(category.id) ? "Thu gọn" : "Mở rộng"}
              onClick={() => toggle(category.id)}
            >
              {expanded.has(category.id) ? <ChevronDown /> : <ChevronRight />}
            </Button>
          ) : (
            <span className="size-8 shrink-0" />
          )}
          {category.code}
        </div>
      ),
      cellClassName: "font-medium",
    },
    { id: "name", header: "Tên danh mục", cell: (category) => category.name },
    {
      id: "description",
      header: "Mô tả",
      cell: (category) => category.description || "—",
      cellClassName: "max-w-sm break-words whitespace-normal",
    },
    {
      id: "actions",
      header: "Hành động",
      cell: (category) => (
        <div className="flex gap-1">
          {category.parentCategoryId === null ? (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Thêm danh mục con"
              title="Thêm danh mục con"
              onClick={() => setAddingChildOf(category)}
            >
              <ListPlus />
            </Button>
          ) : (
            <span className="size-8 shrink-0" />
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setEditing(category)}
          >
            <Pencil />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setDeleting(category)}
          >
            <Trash2 />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Danh mục tài sản
          </h1>
          <p className="mt-2 text-muted-foreground">
            Quản lý danh mục tài sản và các danh mục con.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ExportExcelButton
            fileName="danh-muc-tai-san"
            sheetName="Danh mục tài sản"
            headers={columns
              .filter((column) => column.id !== "actions")
              .map((column) => column.header)}
            rows={allRows.map((category) => [
              category.code,
              "— ".repeat(category.depth) + category.name,
              category.description || "—",
            ])}
            disabled={!categories.isSuccess || categories.isFetching}
          />
          <Button onClick={() => setEditing(null)}>
            <Plus />
            Thêm danh mục
          </Button>
        </div>
      </div>
      {categories.isError ? (
        <Alert variant="destructive">
          <AlertTitle>Không thể tải danh sách danh mục</AlertTitle>
          <AlertDescription>
            <p>{categories.error.message}</p>
            <Button
              variant="outline"
              className="mt-3"
              disabled={categories.isFetching}
              onClick={() => categories.refetch()}
            >
              {categories.isFetching ? "Đang tải..." : "Thử lại"}
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <DataTable
          columns={columns}
          data={visibleRows}
          tableClassName="min-w-[600px]"
          emptyContent="Chưa có danh mục."
          loading="Đang tải danh mục..."
        />
      )}
      {editing !== undefined ? (
        <AssetCategoryDialog
          category={editing}
          onClose={() => setEditing(undefined)}
        />
      ) : null}
      {addingChildOf ? (
        <AssetCategoryDialog
          category={null}
          parent={addingChildOf}
          onClose={() => {
            setExpanded((current) => new Set(current).add(addingChildOf.id));
            setAddingChildOf(null);
          }}
        />
      ) : null}
      {deleting ? (
        <AssetCategoryDeleteDialog
          category={deleting}
          children={descendants}
          onClose={() => setDeleting(null)}
        />
      ) : null}
    </div>
  );
}
