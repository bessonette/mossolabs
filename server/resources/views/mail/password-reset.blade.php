{{-- ResetPasswordNotification. Sentence case, no exclamation marks. --}}
<x-mail::message>
# Reset your password

Someone asked to reset the password for the {{ config('app.name') }} account that uses this email address.

<x-mail::button :url="$url">
Reset password
</x-mail::button>

This link expires in {{ $expires }} minutes and works once.

If you didn't ask for this, you can ignore this email. Your password stays the same.

<x-slot:subcopy>
If the button doesn't work, paste this link into your browser: <span class="break-all">[{{ $url }}]({{ $url }})</span>
</x-slot:subcopy>
</x-mail::message>
