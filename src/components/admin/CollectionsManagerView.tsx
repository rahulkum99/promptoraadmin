import React, { useEffect, useState } from "react";
import {
  extractRtkError,
  useAddAdminCollectionPromptMutation,
  useCreateAdminCollectionMutation,
  useDeleteAdminCollectionMutation,
  useGetAdminCollectionQuery,
  useGetAdminCollectionsQuery,
  useGetAdminPromptsQuery,
  usePublishAdminCollectionMutation,
  useRejectAdminCollectionMutation,
  useRemoveAdminCollectionPromptMutation,
  useUnpublishAdminCollectionMutation,
  useUpdateAdminCollectionMutation,
} from "@/store/adminuserApi";
import type {
  AdminCollection,
  AdminCollectionPrompt,
  CollectionVisibility,
} from "@/types/adminuser";

type CollectionsTab = "pending" | "official" | "all";

const PAGE_SIZE = 20;

function visibilityBadge(visibility: CollectionVisibility) {
  if (visibility === "public") {
    return <span className="badge badge-published">Public</span>;
  }
  if (visibility === "pending") {
    return <span className="badge badge-pending">Pending review</span>;
  }
  return <span className="badge">Private</span>;
}

function promptImage(prompt: AdminCollectionPrompt): string | null {
  return prompt.thumbnail_url || prompt.preview_image || null;
}

function promptLabel(prompt: AdminCollectionPrompt): string {
  return prompt.title || prompt.slug || prompt.id;
}

export default function CollectionsManagerView() {
  const [subTab, setSubTab] = useState<CollectionsTab>("pending");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [visibilityFilter, setVisibilityFilter] = useState("");
  const [featuredFilter, setFeaturedFilter] = useState("");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [promptSearch, setPromptSearch] = useState("");

  const [createName, setCreateName] = useState("");
  const [createDescription, setCreateDescription] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const listFilters = {
    page,
    page_size: PAGE_SIZE,
    ...(subTab === "pending" ? { visibility: "pending" } : {}),
    ...(subTab === "official" ? { official: true } : {}),
    ...(subTab === "all"
      ? {
          search: search.trim() || undefined,
          visibility: visibilityFilter || undefined,
          featured: featuredFilter || undefined,
        }
      : {}),
  };

  const {
    data: listRes,
    isLoading,
    isFetching,
    error: listError,
    refetch,
  } = useGetAdminCollectionsQuery(listFilters);

  const {
    data: detailRes,
    isLoading: isLoadingDetail,
    error: detailError,
  } = useGetAdminCollectionQuery(selectedId ?? "", { skip: !selectedId });

  const { data: promptRes, isFetching: isSearchingPrompts } =
    useGetAdminPromptsQuery(
      { search: promptSearch.trim(), page: 1 },
      { skip: !selectedId || promptSearch.trim().length < 2 }
    );

  const [createCollection, { isLoading: isCreating }] =
    useCreateAdminCollectionMutation();
  const [updateCollection, { isLoading: isSaving }] =
    useUpdateAdminCollectionMutation();
  const [deleteCollection] = useDeleteAdminCollectionMutation();
  const [publishCollection] = usePublishAdminCollectionMutation();
  const [unpublishCollection] = useUnpublishAdminCollectionMutation();
  const [rejectCollection] = useRejectAdminCollectionMutation();
  const [addPrompt] = useAddAdminCollectionPromptMutation();
  const [removePrompt] = useRemoveAdminCollectionPromptMutation();

  const collections = listRes?.data ?? [];
  const meta = listRes?.meta;
  const detail = detailRes?.data;
  const promptHits = promptRes?.data ?? [];
  const displayError =
    error ||
    (listError ? extractRtkError(listError).message : null) ||
    (selectedId && detailError ? extractRtkError(detailError).message : null);

  useEffect(() => {
    if (!detail) return;
    setEditName(detail.name);
    setEditDescription(detail.description ?? "");
    // Fill the form when a different collection opens. Later refetches
    // (add/remove prompt) must not wipe unsaved name edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail?.id]);

  function switchTab(next: CollectionsTab) {
    setSubTab(next);
    setPage(1);
    setError(null);
    setFeedback(null);
  }

  function openCollection(collection: AdminCollection) {
    setSelectedId(collection.id);
    setEditName(collection.name);
    setEditDescription(collection.description ?? "");
    setPromptSearch("");
    setError(null);
  }

  async function runAction(
    action: () => Promise<{ message?: string }>,
    fallback: string
  ) {
    setError(null);
    setFeedback(null);
    try {
      const result = await action();
      setFeedback(result.message || fallback);
    } catch (err) {
      setError(extractRtkError(err).message);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const name = createName.trim();
    if (!name) return;
    const description = createDescription.trim();
    await runAction(async () => {
      const result = await createCollection({
        name,
        ...(description ? { description } : {}),
        visibility: "private",
        is_featured: false,
      }).unwrap();
      setCreateName("");
      setCreateDescription("");
      return result;
    }, "Official collection created.");
  }

  async function handleSaveDetails(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    const name = editName.trim();
    if (!name) {
      setError("Name is required.");
      return;
    }
    await runAction(
      () =>
        updateCollection({
          id: detail.id,
          body: {
            name,
            description: editDescription.trim(),
          },
        }).unwrap(),
      "Collection updated."
    );
  }

  async function handlePublish(collection: { id: string; name: string }) {
    await runAction(
      () => publishCollection(collection.id).unwrap(),
      `Published "${collection.name}".`
    );
  }

  async function handleUnpublish(collection: { id: string; name: string }) {
    await runAction(
      () => unpublishCollection(collection.id).unwrap(),
      `Unpublished "${collection.name}". It is private and no longer featured.`
    );
  }

  async function handleReject(collection: { id: string; name: string }) {
    if (
      !window.confirm(
        `Reject "${collection.name}"? It returns to private and stays off explore.`
      )
    ) {
      return;
    }
    await runAction(
      () => rejectCollection(collection.id).unwrap(),
      `Rejected "${collection.name}".`
    );
  }

  async function handleFeature(featured: boolean) {
    if (!detail || detail.visibility !== "public") return;
    await runAction(
      () =>
        updateCollection({
          id: detail.id,
          body: { is_featured: featured },
        }).unwrap(),
      featured
        ? `Featured "${detail.name}".`
        : `Removed "${detail.name}" from the featured rail.`
    );
  }

  async function handleDelete(collection: { id: string; name: string }) {
    if (!window.confirm(`Delete collection "${collection.name}"?`)) return;
    await runAction(async () => {
      const result = await deleteCollection(collection.id).unwrap();
      if (selectedId === collection.id) setSelectedId(null);
      return result;
    }, `Deleted "${collection.name}".`);
  }

  async function handleAddPrompt(promptId: string, title: string) {
    if (!detail) return;
    await runAction(
      () =>
        addPrompt({ collectionId: detail.id, promptId }).unwrap(),
      `Added "${title}".`
    );
  }

  async function handleRemovePrompt(promptId: string, title: string) {
    if (!detail) return;
    await runAction(
      () =>
        removePrompt({ collectionId: detail.id, promptId }).unwrap(),
      `Removed "${title}".`
    );
  }

  const memberIds = new Set((detail?.items ?? []).map((item) => item.prompt.id));
  const canNext = meta ? meta.page * (meta.page_size || PAGE_SIZE) < meta.total : false;

  return (
    <div className="section-stack">
      <div className="section-header-bar">
        <div>
          <h1 className="section-title">Collections</h1>
          <p className="section-subtitle">
            Review user submissions, publish official playlists, and pin
            featured collections. Staff routes under{" "}
            <code>/api/v1/adminuser/collections/</code>.
          </p>
        </div>
        <div className="tab-pills">
          <button
            type="button"
            className={`tab-pill ${subTab === "pending" ? "active" : ""}`}
            onClick={() => switchTab("pending")}
          >
            Pending queue
          </button>
          <button
            type="button"
            className={`tab-pill ${subTab === "official" ? "active" : ""}`}
            onClick={() => switchTab("official")}
          >
            Official playlists
          </button>
          <button
            type="button"
            className={`tab-pill ${subTab === "all" ? "active" : ""}`}
            onClick={() => switchTab("all")}
          >
            All collections
          </button>
        </div>
      </div>

      {displayError && <div className="alert alert-error">{displayError}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      {subTab === "official" && (
        <form onSubmit={(e) => void handleCreate(e)} className="admin-card admin-form">
          <h3 className="admin-card-title">Create official playlist</h3>
          <p className="admin-card-subtitle">
            Created as an official private draft. Publish it before it appears
            on explore. <code>is_official</code> is set by the server.
          </p>
          <div>
            <label className="form-label">Name *</label>
            <input
              type="text"
              value={createName}
              maxLength={80}
              onChange={(e) => setCreateName(e.target.value)}
              placeholder="Official picks"
              className="form-input"
              required
            />
          </div>
          <div>
            <label className="form-label">Description</label>
            <textarea
              rows={2}
              value={createDescription}
              maxLength={280}
              onChange={(e) => setCreateDescription(e.target.value)}
              placeholder="Curated by Promptora"
              className="form-textarea"
            />
          </div>
          <button type="submit" disabled={isCreating} className="btn btn-primary">
            {isCreating ? "Creating..." : "Create private draft"}
          </button>
        </form>
      )}

      {subTab === "all" && (
        <div className="admin-card filter-toolbar">
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search name or owner email..."
            className="form-input"
          />
          <select
            value={visibilityFilter}
            onChange={(e) => {
              setPage(1);
              setVisibilityFilter(e.target.value);
            }}
            className="form-select"
          >
            <option value="">All visibilities</option>
            <option value="pending">Pending review</option>
            <option value="private">Private</option>
            <option value="public">Public</option>
          </select>
          <select
            value={featuredFilter}
            onChange={(e) => {
              setPage(1);
              setFeaturedFilter(e.target.value);
            }}
            className="form-select"
          >
            <option value="">Featured: Any</option>
            <option value="true">Featured only</option>
            <option value="false">Not featured</option>
          </select>
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="btn btn-secondary"
          >
            {isFetching ? "Syncing..." : "Refresh"}
          </button>
        </div>
      )}

      {subTab !== "all" && (
        <div className="admin-card filter-toolbar">
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="btn btn-secondary"
          >
            {isFetching ? "Syncing..." : "Refresh"}
          </button>
        </div>
      )}

      <div className="admin-card table-container">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Cover</th>
              <th>Collection</th>
              <th>Owner</th>
              <th>Status</th>
              <th>Prompts</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={6} className="empty-cell">
                  Loading collections...
                </td>
              </tr>
            ) : collections.length === 0 ? (
              <tr>
                <td colSpan={6} className="empty-cell">
                  {subTab === "pending"
                    ? "No collections are waiting for review."
                    : subTab === "official"
                      ? "No official playlists yet."
                      : "No collections match the current filters."}
                </td>
              </tr>
            ) : (
              collections.map((collection) => (
                <tr key={collection.id}>
                  <td>
                    {collection.cover_thumbnail_url ? (
                      <img
                        src={collection.cover_thumbnail_url}
                        alt=""
                        className="table-thumb"
                      />
                    ) : (
                      <div className="table-thumb-placeholder" aria-hidden>
                        None
                      </div>
                    )}
                  </td>
                  <td>
                    <div className="row-title">{collection.name}</div>
                    {collection.description && (
                      <div className="row-sub prompt-snippet">
                        {collection.description}
                      </div>
                    )}
                  </td>
                  <td>
                    <div className="row-title">
                      {collection.owner_name || "—"}
                    </div>
                    <div className="row-sub">
                      {collection.owner_email || ""}
                    </div>
                  </td>
                  <td>
                    <div className="flag-badges">
                      {visibilityBadge(collection.visibility)}
                      {collection.is_official && (
                        <span className="badge badge-info">Official</span>
                      )}
                      {collection.is_featured && (
                        <span className="badge badge-featured">Featured</span>
                      )}
                    </div>
                  </td>
                  <td>{collection.prompt_count ?? 0}</td>
                  <td>
                    <div className="btn-group">
                      <button
                        type="button"
                        className="btn btn-secondary btn-xs"
                        onClick={() => openCollection(collection)}
                      >
                        Open
                      </button>
                      {(collection.visibility === "pending" ||
                        (collection.is_official &&
                          collection.visibility !== "public")) && (
                        <button
                          type="button"
                          className="btn btn-primary btn-xs"
                          onClick={() => void handlePublish(collection)}
                        >
                          Publish
                        </button>
                      )}
                      {collection.visibility === "pending" && (
                        <button
                          type="button"
                          className="btn btn-danger btn-xs"
                          onClick={() => void handleReject(collection)}
                        >
                          Reject
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <div className="pagination-bar">
          <span>
            Page {meta?.page ?? page}
            {meta ? ` • ${meta.total} total` : ""}
          </span>
          <div className="btn-group">
            <button
              type="button"
              className="btn btn-secondary btn-xs"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-xs"
              disabled={!canNext}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {selectedId && (
        <div className="modal-backdrop">
          <div className="modal-panel" style={{ maxWidth: 860 }}>
            <div className="modal-header">
              <div>
                <h3 className="admin-card-title">
                  {detail?.name || "Collection"}
                </h3>
                <p className="admin-card-subtitle">
                  <code>GET /api/v1/adminuser/collections/{selectedId}/</code>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="btn btn-secondary btn-xs"
              >
                Close
              </button>
            </div>

            {isLoadingDetail && !detail ? (
              <p className="section-subtitle">Loading collection...</p>
            ) : detail ? (
              <>
                <div className="flag-badges" style={{ marginBottom: 12 }}>
                  {visibilityBadge(detail.visibility)}
                  {detail.is_official && (
                    <span className="badge badge-info">Official</span>
                  )}
                  {detail.is_featured && (
                    <span className="badge badge-featured">Featured</span>
                  )}
                </div>

                {detail.cover_thumbnail_url ? (
                  <img
                    src={detail.cover_thumbnail_url}
                    alt=""
                    style={{
                      width: 96,
                      height: 96,
                      objectFit: "cover",
                      borderRadius: 8,
                      marginBottom: 12,
                    }}
                  />
                ) : (
                  <div
                    className="table-thumb-placeholder"
                    aria-hidden
                    style={{ width: 96, height: 96, marginBottom: 12 }}
                  >
                    No cover
                  </div>
                )}

                <p className="row-sub" style={{ marginBottom: 12 }}>
                  {detail.owner_name || "Unknown owner"}
                  {detail.owner_email ? ` • ${detail.owner_email}` : ""}
                  {" • "}
                  {detail.prompt_count ?? detail.items.length} prompts
                </p>

                <form
                  onSubmit={(e) => void handleSaveDetails(e)}
                  className="admin-form"
                >
                  <div>
                    <label className="form-label">Name</label>
                    <input
                      type="text"
                      value={editName}
                      maxLength={80}
                      onChange={(e) => setEditName(e.target.value)}
                      className="form-input"
                      required
                    />
                  </div>
                  <div>
                    <label className="form-label">Description</label>
                    <textarea
                      rows={3}
                      value={editDescription}
                      maxLength={280}
                      onChange={(e) => setEditDescription(e.target.value)}
                      className="form-textarea"
                    />
                  </div>
                  <div className="btn-group">
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="btn btn-primary btn-xs"
                    >
                      {isSaving ? "Saving..." : "Save details"}
                    </button>
                    {(detail.visibility === "pending" ||
                      (detail.is_official && detail.visibility !== "public")) && (
                      <button
                        type="button"
                        className="btn btn-primary btn-xs"
                        onClick={() => void handlePublish(detail)}
                      >
                        Publish
                      </button>
                    )}
                    {detail.visibility === "public" && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-xs"
                        onClick={() => void handleUnpublish(detail)}
                      >
                        Unpublish
                      </button>
                    )}
                    {detail.visibility === "pending" && (
                      <button
                        type="button"
                        className="btn btn-danger btn-xs"
                        onClick={() => void handleReject(detail)}
                      >
                        Reject
                      </button>
                    )}
                    {detail.visibility === "public" && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-xs"
                        onClick={() => void handleFeature(!detail.is_featured)}
                      >
                        {detail.is_featured ? "Unfeature" : "Feature"}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-danger btn-xs"
                      onClick={() => void handleDelete(detail)}
                    >
                      Delete
                    </button>
                  </div>
                </form>

                <hr className="divider" />

                <h4 className="admin-card-title">Prompts</h4>
                {detail.items.length === 0 ? (
                  <p className="section-subtitle">This collection is empty.</p>
                ) : (
                  <div className="table-container">
                    <table className="admin-table">
                      <tbody>
                        {detail.items.map((item) => {
                          const image = promptImage(item.prompt);
                          const label = promptLabel(item.prompt);
                          return (
                            <tr key={item.id}>
                              <td>
                                {image ? (
                                  <img src={image} alt="" className="table-thumb" />
                                ) : (
                                  <div
                                    className="table-thumb-placeholder"
                                    aria-hidden
                                  >
                                    None
                                  </div>
                                )}
                              </td>
                              <td>
                                <div className="row-title">{label}</div>
                                <div className="row-sub">{item.prompt.id}</div>
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className="btn btn-danger btn-xs"
                                  onClick={() =>
                                    void handleRemovePrompt(item.prompt.id, label)
                                  }
                                >
                                  Remove
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                <div style={{ marginTop: 16 }}>
                  <label className="form-label">Add a prompt</label>
                  <input
                    type="search"
                    value={promptSearch}
                    onChange={(e) => setPromptSearch(e.target.value)}
                    placeholder="Search prompts by title (2+ characters)..."
                    className="form-input"
                  />
                  {promptSearch.trim().length >= 2 && (
                    <div className="table-container" style={{ marginTop: 8 }}>
                      <table className="admin-table">
                        <tbody>
                          {isSearchingPrompts ? (
                            <tr>
                              <td className="empty-cell">Searching prompts...</td>
                            </tr>
                          ) : promptHits.length === 0 ? (
                            <tr>
                              <td className="empty-cell">No prompts found.</td>
                            </tr>
                          ) : (
                            promptHits.slice(0, 8).map((prompt) => {
                              const alreadyAdded = memberIds.has(prompt.id);
                              return (
                                <tr key={prompt.id}>
                                  <td>
                                    {prompt.preview_image ? (
                                      <img
                                        src={prompt.preview_image}
                                        alt=""
                                        className="table-thumb"
                                      />
                                    ) : (
                                      <div
                                        className="table-thumb-placeholder"
                                        aria-hidden
                                      >
                                        None
                                      </div>
                                    )}
                                  </td>
                                  <td>
                                    <div className="row-title">{prompt.title}</div>
                                    <div className="row-sub">{prompt.slug}</div>
                                  </td>
                                  <td>
                                    <button
                                      type="button"
                                      className="btn btn-primary btn-xs"
                                      disabled={alreadyAdded}
                                      onClick={() =>
                                        void handleAddPrompt(prompt.id, prompt.title)
                                      }
                                    >
                                      {alreadyAdded ? "Added" : "Add"}
                                    </button>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
