export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="workspace-page-heading">
      <div className="min-w-0">
        <h1 className="font-display">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl">{description}</p>}
      </div>
      {action}
    </div>
  );
}
