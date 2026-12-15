# Image-intent routing contract

The request “make a bearded dragon” is best treated as an image-generation request when it appears in a general creative chat context: it contains a creation verb and a visual subject. The classifier must be conservative around:

- informational prompts such as “what is a bearded dragon?”;
- coding prompts such as “make a chess game”;
- underspecified follow-ups such as “make it beautiful” unless the active context is already visual.

## Expected behavior

1. Detect image intent before the normal chat request is submitted.
2. Show the user a lightweight confirmation or visibly switch the composer target to Image.
3. Route to the existing local Images/ComfyUI generation action.
4. Keep the original prompt as the image prompt; do not silently rewrite it into a text answer.
5. If confidence is low, ask whether the user wants an image or a description.

This isolated contract does not alter the production router or invoke image generation.
