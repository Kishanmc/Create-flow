import { AgentRequestError } from '@fal-ai/client'
import type { ErrorRequestHandler } from 'express'
import multer from 'multer'

export class HttpError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message)
    this.name = 'HttpError'
  }
}

function mapFalRequestError(error: AgentRequestError): HttpError {
  switch (error.status) {
    case 401:
    case 403:
      return new HttpError(
        502,
        'The fal Agent could not authenticate. Check that FAL_KEY has the AGENT permission.',
      )
    case 402:
      return new HttpError(402, 'The fal account needs available credits to run this request.')
    case 429:
      return new HttpError(429, 'The fal Agent is receiving too many requests. Please try again shortly.')
    case 400:
    case 422:
      return new HttpError(400, 'The fal Agent could not accept this request. Check the prompt and reference file.')
    default:
      return new HttpError(502, 'The fal Agent is temporarily unavailable. Please try again.')
  }
}

export const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.headersSent) {
    next(error)
    return
  }

  let publicError: HttpError
  if (error instanceof HttpError) {
    publicError = error
  } else if (error instanceof AgentRequestError) {
    console.error('fal Agent request failed', {
      status: error.status,
      responseId: error.responseId,
    })
    publicError = mapFalRequestError(error)
  } else if (error instanceof multer.MulterError) {
    publicError = error.code === 'LIMIT_FILE_SIZE'
      ? new HttpError(413, 'Reference files must be 15 MB or smaller.')
      : new HttpError(400, 'The reference file could not be uploaded.')
  } else {
    console.error('Unhandled API error', {
      name: error instanceof Error ? error.name : 'UnknownError',
    })
    publicError = new HttpError(500, 'Something went wrong. Please try again.')
  }

  response.status(publicError.statusCode).json({
    error: { message: publicError.message },
  })
}
