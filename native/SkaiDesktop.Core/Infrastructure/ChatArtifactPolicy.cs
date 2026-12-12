using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;
using SkaiDesktop.Core.Models;

namespace SkaiDesktop.Core.Infrastructure;

public static partial class ChatArtifactPolicy
{
    public const int MaxArtifactBytes = 250_000;
    private const int MaxArtifactsPerMessage = 4;

    public static void Validate(IReadOnlyCollection<ChatArtifact?>? artifacts)
    {
        if (artifacts is null) return;
        if (artifacts.Count > MaxArtifactsPerMessage) throw new InvalidDataException("A message contains too many generated files.");
        foreach (var artifact in artifacts)
        {
            if (artifact is null || string.IsNullOrWhiteSpace(artifact.FileName) || string.IsNullOrWhiteSpace(artifact.MediaType)
                || string.IsNullOrWhiteSpace(artifact.ContentBase64) || string.IsNullOrWhiteSpace(artifact.Sha256)
                || artifact.Kind != "download" || !MetadataMatches(artifact.FileName, artifact.MediaType))
                throw new InvalidDataException("The generated file metadata is not supported.");
            if (artifact.SizeBytes is < 1 or > MaxArtifactBytes || artifact.ContentBase64.Length > ((MaxArtifactBytes + 2) / 3 * 4))
                throw new InvalidDataException("The generated file exceeds the local size limit.");
            byte[] bytes;
            try { bytes = Convert.FromBase64String(artifact.ContentBase64); }
            catch (FormatException exception) { throw new InvalidDataException("The generated file encoding is invalid.", exception); }
            if (bytes.Length != artifact.SizeBytes || !Sha256().IsMatch(artifact.Sha256))
                throw new InvalidDataException("The generated file size or checksum is invalid.");
            var actual = Convert.ToHexStringLower(SHA256.HashData(bytes));
            if (!CryptographicOperations.FixedTimeEquals(Convert.FromHexString(actual), Convert.FromHexString(artifact.Sha256)))
                throw new InvalidDataException("The generated file checksum does not match its contents.");
            if (artifact.MediaType == "model/gltf-binary") ValidateGlb(bytes);
        }
    }

    private static bool MetadataMatches(string fileName, string mediaType) =>
        (fileName == "chess-pawn.obj" && mediaType == "model/obj")
        || (fileName == "chess-pawn.glb" && mediaType == "model/gltf-binary");

    private static void ValidateGlb(byte[] bytes)
    {
        try
        {
            var span = bytes.AsSpan();
            if (span.Length < 28 || BinaryPrimitives.ReadUInt32LittleEndian(span) != 0x46546c67
                || BinaryPrimitives.ReadUInt32LittleEndian(span[4..]) != 2 || BinaryPrimitives.ReadUInt32LittleEndian(span[8..]) != span.Length)
                throw new InvalidDataException("The GLB header is invalid.");
            var jsonLength = checked((int)BinaryPrimitives.ReadUInt32LittleEndian(span[12..]));
            if (BinaryPrimitives.ReadUInt32LittleEndian(span[16..]) != 0x4e4f534a || jsonLength <= 0 || jsonLength % 4 != 0 || 20L + jsonLength + 8 > span.Length)
                throw new InvalidDataException("The GLB JSON chunk is invalid.");
            var binaryHeaderOffset = 20 + jsonLength;
            var binaryLength = checked((int)BinaryPrimitives.ReadUInt32LittleEndian(span[binaryHeaderOffset..]));
            var binaryType = BinaryPrimitives.ReadUInt32LittleEndian(span[(binaryHeaderOffset + 4)..]);
            var binaryStart = binaryHeaderOffset + 8;
            if (binaryType != 0x004e4942 || binaryLength % 4 != 0 || binaryStart + (long)binaryLength != span.Length)
                throw new InvalidDataException("The GLB binary chunk is invalid.");

            using var json = JsonDocument.Parse(bytes.AsMemory(20, jsonLength));
            var root = json.RootElement;
            if (root.GetProperty("asset").GetProperty("version").GetString() != "2.0") throw new InvalidDataException("The GLB version is unsupported.");
            var buffers = root.GetProperty("buffers");
            if (buffers.GetArrayLength() != 1) throw new InvalidDataException("The GLB must contain one embedded buffer.");
            var declaredBufferLength = buffers[0].GetProperty("byteLength").GetInt32();
            if (declaredBufferLength < 1 || declaredBufferLength > binaryLength || binaryLength - declaredBufferLength > 3)
                throw new InvalidDataException("The GLB embedded buffer length is invalid.");

            var primitive = root.GetProperty("meshes")[0].GetProperty("primitives")[0];
            if (primitive.GetProperty("attributes").GetProperty("POSITION").GetInt32() != 0 || primitive.GetProperty("indices").GetInt32() != 1)
                throw new InvalidDataException("The GLB mesh accessors are invalid.");
            var bufferViews = root.GetProperty("bufferViews");
            var accessors = root.GetProperty("accessors");
            if (bufferViews.GetArrayLength() < 2 || accessors.GetArrayLength() < 2) throw new InvalidDataException("The GLB is missing mesh data.");
            var vertexAccessor = accessors[0];
            var indexAccessor = accessors[1];
            var vertexCount = vertexAccessor.GetProperty("count").GetInt32();
            var indexCount = indexAccessor.GetProperty("count").GetInt32();
            if (vertexAccessor.GetProperty("componentType").GetInt32() != 5126 || vertexAccessor.GetProperty("type").GetString() != "VEC3"
                || indexAccessor.GetProperty("componentType").GetInt32() != 5123 || indexAccessor.GetProperty("type").GetString() != "SCALAR"
                || vertexCount < 3 || vertexCount > MaxArtifactBytes / 12
                || indexCount < 3 || indexCount > MaxArtifactBytes / 2 || indexCount % 3 != 0)
                throw new InvalidDataException("The GLB vertex or index accessor has an unsupported layout.");

            var vertexData = ResolveAccessor(vertexAccessor, bufferViews[0], declaredBufferLength, binaryStart, span, vertexCount * 12, 4, 34962);
            var indexData = ResolveAccessor(indexAccessor, bufferViews[1], declaredBufferLength, binaryStart, span, indexCount * 2, 2, 34963);
            var minimum = new[] { float.PositiveInfinity, float.PositiveInfinity, float.PositiveInfinity };
            var maximum = new[] { float.NegativeInfinity, float.NegativeInfinity, float.NegativeInfinity };
            for (var vertex = 0; vertex < vertexCount; vertex++)
                for (var axis = 0; axis < 3; axis++)
                {
                    var bits = BinaryPrimitives.ReadInt32LittleEndian(span[(vertexData + vertex * 12 + axis * 4)..]);
                    var value = BitConverter.Int32BitsToSingle(bits);
                    if (!float.IsFinite(value)) throw new InvalidDataException("The GLB contains a non-finite vertex.");
                    minimum[axis] = Math.Min(minimum[axis], value);
                    maximum[axis] = Math.Max(maximum[axis], value);
                }
            ValidateBounds(vertexAccessor.GetProperty("min"), minimum);
            ValidateBounds(vertexAccessor.GetProperty("max"), maximum);
            for (var index = 0; index < indexCount; index++)
                if (BinaryPrimitives.ReadUInt16LittleEndian(span[(indexData + index * 2)..]) >= vertexCount)
                    throw new InvalidDataException("The GLB index exceeds the vertex count.");
        }
        catch (InvalidDataException) { throw; }
        catch (Exception exception) when (exception is JsonException or KeyNotFoundException or InvalidOperationException or ArgumentException or OverflowException or IndexOutOfRangeException)
        { throw new InvalidDataException("The GLB structure is invalid.", exception); }
    }

    private static int ResolveAccessor(JsonElement accessor, JsonElement bufferView, int declaredBufferLength, int binaryStart, ReadOnlySpan<byte> bytes, int requiredBytes, int alignment, int target)
    {
        if (bufferView.GetProperty("buffer").GetInt32() != 0 || bufferView.GetProperty("target").GetInt32() != target)
            throw new InvalidDataException("The GLB buffer view target is invalid.");
        var viewOffset = bufferView.TryGetProperty("byteOffset", out var viewOffsetValue) ? viewOffsetValue.GetInt32() : 0;
        var accessorOffset = accessor.TryGetProperty("byteOffset", out var accessorOffsetValue) ? accessorOffsetValue.GetInt32() : 0;
        var viewLength = bufferView.GetProperty("byteLength").GetInt32();
        var end = (long)viewOffset + accessorOffset + requiredBytes;
        var viewEnd = (long)viewOffset + viewLength;
        if (viewOffset < 0 || accessorOffset < 0 || viewLength < 0 || ((long)viewOffset + accessorOffset) % alignment != 0
            || accessorOffset + (long)requiredBytes > viewLength || end > declaredBufferLength || binaryStart + end > bytes.Length || end > viewEnd)
            throw new InvalidDataException("The GLB accessor exceeds its buffer view.");
        return binaryStart + viewOffset + accessorOffset;
    }

    private static void ValidateBounds(JsonElement bounds, float[] expected)
    {
        if (bounds.GetArrayLength() != 3) throw new InvalidDataException("The GLB bounds are invalid.");
        for (var axis = 0; axis < 3; axis++)
            if (bounds[axis].GetSingle() != expected[axis]) throw new InvalidDataException("The GLB bounds do not match its vertices.");
    }

    [GeneratedRegex("^[a-f0-9]{64}$", RegexOptions.CultureInvariant)]
    private static partial Regex Sha256();
}
