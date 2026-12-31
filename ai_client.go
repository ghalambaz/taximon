package main

import (
	"github.com/anthropics/anthropic-sdk-go/v2"
	"github.com/anthropics/anthropic-sdk-go/v2/option"
)

func newClientWithKey(key string) anthropic.Client {
	return anthropic.NewClient(option.WithAPIKey(key))
}
