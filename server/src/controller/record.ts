import type { Request, Response } from 'express';
import { s3Client } from '../config/aws.js';
import { CreateMultipartUploadCommand, UploadPartCommand, CompleteMultipartUploadCommand, GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createRecordingKey, isRecordingKey } from '../utils/recordingKey.js';

const BUCKET_NAME = process.env.AWS_BUCKET_NAME;
const MAX_LOOKUP_KEYS = 50;

// 1. Start multipart upload
export const startRecording = async (_req: Request, res: Response): Promise<void> => {
    try {
        const key = createRecordingKey();

        const command = new CreateMultipartUploadCommand({
            Bucket: BUCKET_NAME,
            Key: key,
            ContentType: 'video/webm'
        });
        const upload = await s3Client.send(command);
        res.json({ uploadId: upload.UploadId, key });
    } catch (error) {
        console.error("Start upload error:", error);
        res.status(500).json({ error: 'Failed to start upload' });
    }
};

// 2. Upload part
export const uploadPart = async (req: Request, res: Response): Promise<void> => {
    try {
        const { uploadId, key, partNumber } = req.query;
        if (!uploadId || !isRecordingKey(key) || !partNumber) {
            res.status(400).json({ error: 'Missing parameters' });
            return;
        }


        const command = new UploadPartCommand({
            Bucket: BUCKET_NAME,
            Key: key,
            UploadId: uploadId as string,
            PartNumber: parseInt(partNumber as string),
            Body: req.body
        });

        const response = await s3Client.send(command);
        res.json({ ETag: response.ETag });
    } catch (error) {
        console.error("Upload part error:", error);
        res.status(500).json({ error: 'Failed to upload part' });
    }
};

// 3. Complete upload
export const completeRecording = async (req: Request, res: Response): Promise<void> => {
    try {
        const { uploadId, key, parts } = req.body;
        if (!uploadId || !isRecordingKey(key) || !parts || !Array.isArray(parts)) {
            res.status(400).json({ error: 'Missing parameters' });
            return;
        }

        const command = new CompleteMultipartUploadCommand({
            Bucket: BUCKET_NAME,
            Key: key,
            UploadId: uploadId,
            MultipartUpload: {
                // Must be sorted by PartNumber!
                Parts: parts.sort((a, b) => a.PartNumber - b.PartNumber)
            }
        });

        await s3Client.send(command);
        res.json({ success: true, key });
    } catch (error) {
        console.error("Complete upload error:", error);
        res.status(500).json({ error: 'Failed to complete upload' });
    }
};

// 4. Look up recordings the caller already has the keys for
export const lookupRecordings = async (req: Request, res: Response): Promise<void> => {
    const keys: unknown = req.body?.keys;
    if (!Array.isArray(keys) || keys.length > MAX_LOOKUP_KEYS) {
        res.status(400).json({ error: `Send up to ${MAX_LOOKUP_KEYS} recording keys` });
        return;
    }

    try {
        const files = await Promise.all(keys.filter(isRecordingKey).map(async (key) => {
            try {
                const head = await s3Client.send(new HeadObjectCommand({ Bucket: BUCKET_NAME, Key: key }));
                return { key, lastModified: head.LastModified, size: head.ContentLength };
            } catch (error) {
                // Expired or never finished
                if ((error as { name?: string }).name === 'NotFound') return null;
                throw error;
            }
        }));
        res.json({ files: files.filter((file) => file !== null) });
    } catch (error) {
        console.error("Lookup recordings error:", error);
        res.status(500).json({ error: 'Failed to look up recordings' });
    }
};

// 5. Get video pre-signed URL
export const getVideoUrl = async (req: Request, res: Response): Promise<void> => {
    try {
        const { key } = req.query;
        if (!isRecordingKey(key)) {
            res.status(400).json({ error: 'Invalid recording key' });
            return;
        }

        const command = new GetObjectCommand({
            Bucket: BUCKET_NAME,
            Key: key,
            ResponseContentDisposition: `attachment; filename="${key}"`
        });

        const url = await getSignedUrl(s3Client, command, { expiresIn: 3600 });
        res.json({ url });
    } catch (error) {
        console.error("Get URL error:", error);
        res.status(500).json({ error: 'Failed to get url' });
    }
};
