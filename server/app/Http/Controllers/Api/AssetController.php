<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Builder\StoreAssetRequest;
use App\Http\Resources\AssetResource;
use App\Models\Agency;
use App\Models\Asset;
use App\Models\Workspace;
use App\Services\AssetStore;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;
use ZipArchive;

/**
 * The images of a workspace: hosted while emails are built, not for sending (see
 * App\Models\Asset). The last two methods serve the files themselves and take no token:
 * `clean` needs a signed link, `public` an unguessable id and shows the banded copy.
 */
class AssetController extends Controller
{
    /**
     * List images
     *
     * By name. Each `url` is a signed link to the clean image that lasts an hour.
     */
    public function index(Agency $agency, Workspace $workspace)
    {
        Gate::authorize('build', $workspace);

        return AssetResource::collection($workspace->assets()->orderBy('name')->get());
    }

    /**
     * Upload an image
     *
     * Multipart, field `file`: JPEG, PNG, GIF or WebP, up to 2 MB and 4000 × 4000 px. `name`
     * defaults to the file's name; it is slugged and given the extension of the real type.
     * A name already in use is a 422 unless `replace` is true. The workspace's images are
     * capped in total (422 on `file` when full).
     */
    public function store(StoreAssetRequest $request, Agency $agency, Workspace $workspace, AssetStore $store)
    {
        Gate::authorize('build', $workspace);

        $asset = $store->store($workspace, $request->file('file'), $request->validated('name'), $request->boolean('replace'));

        return (new AssetResource($asset))->response()->setStatusCode(201);
    }

    /**
     * Delete an image
     *
     * 204. Emails that refer to it show a broken image and a warning until it is back.
     */
    public function destroy(Agency $agency, Workspace $workspace, Asset $asset): Response
    {
        Gate::authorize('build', $workspace);

        $asset->delete();

        return response()->noContent();
    }

    /**
     * Download every image
     *
     * A zip of the clean originals under their names, to upload wherever the client hosts
     * images (the workspace's `image_base_url`). 404 when there are none.
     */
    public function zip(Agency $agency, Workspace $workspace): BinaryFileResponse
    {
        Gate::authorize('build', $workspace);

        $assets = $workspace->assets()->orderBy('name')->get();
        abort_if($assets->isEmpty(), 404, 'This workspace has no images.');

        $path = tempnam(sys_get_temp_dir(), 'assets');
        $zip = new ZipArchive;
        $zip->open($path, ZipArchive::OVERWRITE);
        foreach ($assets as $asset) {
            $zip->addFromString($asset->name, (string) Asset::disk()->get($asset->path('clean')));
        }
        $zip->close();

        return response()->download($path, "{$workspace->slug}-images.zip", ['Content-Type' => 'application/zip'])->deleteFileAfterSend();
    }

    /**
     * The clean image
     *
     * Reached only through the signed `url` of an image (the `signed` middleware); no token.
     *
     * @unauthenticated
     */
    public function clean(Request $request, Asset $asset): StreamedResponse
    {
        // A link made before the image was replaced must not show the new file.
        abort_unless($request->query('v') === $asset->public_id, 404);

        return $this->serve($asset, 'clean', 'private, max-age=3600');
    }

    /**
     * The public, banded image
     *
     * What `public_url` points at. No token: the id in the path is the credential.
     *
     * @unauthenticated
     */
    public function public(string $publicId, string $name): StreamedResponse
    {
        $asset = Asset::where('public_id', $publicId)->where('name', $name)->firstOrFail();

        // The id changes whenever the file does, so this can be cached for good.
        return $this->serve($asset, 'public', 'public, max-age=31536000, immutable');
    }

    private function serve(Asset $asset, string $variant, string $cache): StreamedResponse
    {
        abort_unless(Asset::disk()->exists($asset->path($variant)), 404);

        return Asset::disk()->response($asset->path($variant), $asset->name, [
            'Content-Type' => $asset->mime,
            'Cache-Control' => $cache,
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'",
            'Cross-Origin-Resource-Policy' => 'cross-origin',
        ]);
    }
}
