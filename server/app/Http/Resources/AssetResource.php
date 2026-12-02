<?php

namespace App\Http\Resources;

use App\Models\Asset;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An image of a workspace. MJML refers to it as `asset:{name}`. `url` is the clean image
 * behind a signed link that stops working at `url_expires_at` (ask again for a new one);
 * `public_url` lasts, and shows the image with a "preview" band across the bottom.
 *
 * @mixin Asset
 */
class AssetResource extends JsonResource
{
    /**
     * @scramble-return array{
     *   id: int,
     *   name: string,
     *   mime: string,
     *   size: int,
     *   width: int,
     *   height: int,
     *   url: string,
     *   url_expires_at: string,
     *   public_url: string,
     *   created_at: string,
     *   updated_at: string,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'mime' => $this->mime,
            'size' => $this->size,
            'width' => $this->width,
            'height' => $this->height,
            'url' => $this->cleanUrl(),
            'url_expires_at' => Asset::cleanUrlExpiry()->toJSON(),
            'public_url' => $this->publicUrl(),
            'created_at' => $this->created_at?->toJSON(),
            'updated_at' => $this->updated_at?->toJSON(),
        ];
    }
}
